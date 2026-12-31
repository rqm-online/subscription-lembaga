import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_FEATURE_KEYS,
  areAllFeaturesLocked,
  getFeatureForRoutePath,
  getFirstUnlockedKioskPath,
  isAnyFeatureUnlocked,
  isFeatureLocked,
  KEUANGAN_FEATURE_KEYS,
  PACKAGE_PRESETS,
  parseLockedFeatures,
  PORTAL_ORTU_KEUANGAN_FEATURES,
} from "../../src/lib/features";
import {
  evaluateTenantLicense,
  slugifyLembagaName,
  type TenantRecord,
} from "../../src/lib/tenant";
import { validateSuperadminGateToken } from "../../src/lib/superadmin-gate";
import {
  decryptInfraSecret,
  encryptInfraSecret,
  tryDecryptInfraSecret,
  validateRemoteDbUrl,
  validateVercelDeployHookUrl,
  validateWebUrl,
} from "../../src/lib/infra-crypto";
import { createClient } from "@libsql/client";
import { applySchemaAndSeedToClient } from "../../src/lib/turso-provisioner";
import {
  parseGitHubRepoInput,
  shouldExcludeFileForGitHub,
} from "../../src/lib/github-provisioner";
import { normalizePengurusEmail } from "../../src/lib/env-bootstrap";
import { prefixTenantPath } from "../../src/lib/tenant-path";

function makeTenant(overrides: Partial<TenantRecord> = {}): TenantRecord {
  return {
    id: "cabang-1",
    namaCabang: "Rumah Qur'an Mujaddid",
    slug: "rq-mujaddid",
    jenisLembaga: "RQ",
    alamat: "Garut",
    isAktif: true,
    fiturTerkunci: "[]",
    tipeLisensi: "lifetime",
    paketNama: "Jual Putus",
    hargaLisensi: 0,
    tanggalMulaiLangganan: new Date("2026-01-01T00:00:00.000+07:00"),
    tanggalBerakhirLangganan: null,
    qrisStaticPayload: null,
    namaBank: null,
    nomorRekening: null,
    atasNamaRekening: null,
    dbUrl: null,
    dbTokenEncrypted: null,
    githubUrl: null,
    deploymentUrl: null,
    deployHookEncrypted: null,
    catatanInfra: null,
    createdAt: new Date("2026-01-01T00:00:00.000+07:00"),
    ...overrides,
  };
}

test("parseLockedFeatures memfilter key yang valid saja", () => {
  const parsed = parseLockedFeatures(
    JSON.stringify(["keuangan.wakaf", "invalid.key", "db.santri_privat"])
  );
  assert.deepEqual(parsed, ["keuangan.wakaf", "db.santri_privat"]);
  assert.deepEqual(parseLockedFeatures("bukan-json"), []);
  assert.deepEqual(parseLockedFeatures(null), []);
});

test("isFeatureLocked mendeteksi fitur terkunci dengan akurat", () => {
  const raw = JSON.stringify(["keuangan.buku_kas", "db.psb"]);
  assert.equal(isFeatureLocked(raw, "keuangan.buku_kas"), true);
  assert.equal(isFeatureLocked(raw, "db.psb"), true);
  assert.equal(isFeatureLocked(raw, "db.santri"), false);
  assert.ok(ALL_FEATURE_KEYS.includes("keuangan.wakaf"));
});

test("evaluateTenantLicense menangani jual putus (lifetime) dan bulanan (subscription)", () => {
  const now = new Date("2026-12-31T09:00:00.000+07:00");

  // Lifetime aktif
  const lifetime = evaluateTenantLicense(makeTenant({ tipeLisensi: "lifetime", isAktif: true }), now);
  assert.equal(lifetime.valid, true);
  assert.equal(lifetime.daysRemaining, null);

  // Nonaktif / suspend
  const inactive = evaluateTenantLicense(makeTenant({ isAktif: false }), now);
  assert.equal(inactive.valid, false);
  assert.equal(inactive.reason, "inactive");

  // Subscription masih aktif
  const subActive = evaluateTenantLicense(
    makeTenant({
      tipeLisensi: "subscription",
      tanggalBerakhirLangganan: new Date("2027-01-10T23:59:59.000+07:00"),
    }),
    now
  );
  assert.equal(subActive.valid, true);
  assert.ok((subActive.daysRemaining ?? 0) > 0);

  // Subscription kedaluwarsa
  const subExpired = evaluateTenantLicense(
    makeTenant({
      tipeLisensi: "subscription",
      tanggalBerakhirLangganan: new Date("2026-12-30T23:59:59.000+07:00"),
    }),
    now
  );
  assert.equal(subExpired.valid, false);
  assert.equal(subExpired.reason, "expired");
});

test("slugifyLembagaName membentuk slug aman", () => {
  assert.equal(slugifyLembagaName("MDT Al-Ikhlas Garut!"), "mdt-al-ikhlas-garut");
});

test("validateSuperadminGateToken bersifat fail-closed", () => {
  const prev = process.env.SUPERADMIN_ENTRY_TOKEN;
  try {
    delete process.env.SUPERADMIN_ENTRY_TOKEN;
    assert.equal(validateSuperadminGateToken("apa-saja"), false);

    process.env.SUPERADMIN_ENTRY_TOKEN = "pintu-rahasia-super-aman";
    assert.equal(validateSuperadminGateToken("salah"), false);
    assert.equal(validateSuperadminGateToken(""), false);
    assert.equal(validateSuperadminGateToken("pintu-rahasia-super-aman"), true);
  } finally {
    if (prev === undefined) delete process.env.SUPERADMIN_ENTRY_TOKEN;
    else process.env.SUPERADMIN_ENTRY_TOKEN = prev;
  }
});

test("encryptInfraSecret & decryptInfraSecret round-trip aman", () => {
  const prevSecret = process.env.BETTER_AUTH_SECRET;
  try {
    process.env.BETTER_AUTH_SECRET = "unit-test-secret-key-minimum-32-chars";
    const token = "eyJhbGciOiJFZERTQSJ9.supersecret.token";
    const encrypted = encryptInfraSecret(token);
    assert.ok(encrypted.startsWith("enc:v1:"));
    assert.notEqual(encrypted, token);
    assert.equal(decryptInfraSecret(encrypted), token);
    assert.equal(decryptInfraSecret(null), "");
  } finally {
    if (prevSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = prevSecret;
  }
});

test("validateRemoteDbUrl, validateVercelDeployHookUrl & validateWebUrl memblokir skema/host berbahaya", () => {
  assert.equal(validateRemoteDbUrl("libsql://db-alhidayah.turso.io").ok, true);
  assert.equal(validateRemoteDbUrl("https://db-alhidayah.turso.io").ok, true);
  assert.equal(validateRemoteDbUrl("http://db-alhidayah.turso.io").ok, false);
  assert.equal(validateRemoteDbUrl("file:./sqlite.db").ok, false);
  assert.equal(validateWebUrl("https://github.com/org/repo", "GitHub").ok, true);
  assert.equal(validateWebUrl("javascript:alert(1)", "GitHub").ok, false);

  assert.equal(
    validateVercelDeployHookUrl("https://api.vercel.com/v1/integrations/deploy/prj_123/abc").ok,
    true
  );
  assert.equal(
    validateVercelDeployHookUrl("http://api.vercel.com/v1/integrations/deploy/prj_123/abc").ok,
    false
  );
  assert.equal(validateVercelDeployHookUrl("http://127.0.0.1:8080/hook").ok, false);
  assert.equal(validateVercelDeployHookUrl("https://169.254.169.254/latest/meta-data/").ok, false);
  assert.equal(validateVercelDeployHookUrl("https://evil.com/v1/integrations/deploy/x").ok, false);
});

test("tryDecryptInfraSecret menandai kegagalan dekripsi dengan jelas", () => {
  const prevSecret = process.env.BETTER_AUTH_SECRET;
  try {
    process.env.BETTER_AUTH_SECRET = "unit-test-secret-key-minimum-32-chars";
    const encrypted = encryptInfraSecret("secret-token-123");
    assert.deepEqual(tryDecryptInfraSecret(encrypted), {
      ok: true,
      value: "secret-token-123",
      failed: false,
    });
    assert.deepEqual(tryDecryptInfraSecret(null), {
      ok: true,
      value: "",
      failed: false,
    });

    process.env.BETTER_AUTH_SECRET = "different-secret-key-minimum-32-chars";
    assert.deepEqual(tryDecryptInfraSecret(encrypted), {
      ok: false,
      value: "",
      failed: true,
    });
  } finally {
    if (prevSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = prevSecret;
  }
});

test("applySchemaAndSeedToClient membuat skema & seed idempoten di DB baru", async () => {
  const client = createClient({ url: ":memory:" });
  const now = new Date("2026-12-31T04:00:00Z");
  const seedPayload = {
    cabang: {
      id: "cab-test-1",
      namaCabang: "RQ Test Mandiri",
      slug: "rq-test-mandiri",
      jenisLembaga: "RQ",
      alamat: "Bandung",
      isAktif: true,
      fiturTerkunci: "[]",
      tipeLisensi: "lifetime",
      paketNama: "Jual Putus",
      hargaLisensi: 2500000,
      tanggalMulaiLangganan: now,
      tanggalBerakhirLangganan: null,
      qrisStaticPayload: null,
      namaBank: null,
      nomorRekening: null,
      atasNamaRekening: null,
      createdAt: now,
    },
    profil: null,
    admins: [
      {
        user: {
          id: "adm-1",
          name: "Admin Test",
          email: "admin@test.rq",
          emailVerified: true,
          image: null,
          role: "admin_cabang",
          idCabang: "cab-test-1",
          createdAt: now,
          updatedAt: now,
        },
        account: {
          id: "acc-1",
          accountId: "adm-1",
          providerId: "credential",
          userId: "adm-1",
          password: "hashed-password",
          createdAt: now,
          updatedAt: now,
        },
      },
    ],
  };

  try {
    const first = await applySchemaAndSeedToClient(client, seedPayload);
    assert.equal(first.success, true);
    assert.ok((first.tablesChecked ?? 0) >= 35);
    assert.equal(first.adminsSynced, 1);

    // Jalankan kedua kali untuk pastikan idempoten tanpa error
    const second = await applySchemaAndSeedToClient(client, seedPayload);
    assert.equal(second.success, true);
    assert.equal(second.columnsAdded, 0);

    const cabangRes = await client.execute("SELECT nama_cabang, db_token_encrypted FROM cabang WHERE id = 'cab-test-1'");
    assert.equal(cabangRes.rows[0]?.nama_cabang, "RQ Test Mandiri");
    assert.equal(cabangRes.rows[0]?.db_token_encrypted, null);

    const userRes = await client.execute("SELECT email FROM user WHERE id = 'adm-1'");
    assert.equal(userRes.rows[0]?.email, "admin@test.rq");
  } finally {
    client.close();
  }
});

test("parseGitHubRepoInput & shouldExcludeFileForGitHub menjaga keamanan push", () => {
  assert.deepEqual(parseGitHubRepoInput("https://github.com/rqm-online/RQ.Al-Hidayah"), {
    owner: "rqm-online",
    repo: "RQ.Al-Hidayah",
    htmlUrl: "https://github.com/rqm-online/RQ.Al-Hidayah",
  });
  assert.deepEqual(parseGitHubRepoInput("rqm-online/master.git"), {
    owner: "rqm-online",
    repo: "master",
    htmlUrl: "https://github.com/rqm-online/master",
  });
  assert.equal(parseGitHubRepoInput("https://evil.com/owner/repo"), null);

  // Rahasia & lokal DB wajib diblokir saat push ke GitHub
  assert.equal(shouldExcludeFileForGitHub(".env"), true);
  assert.equal(shouldExcludeFileForGitHub(".env.local"), true);
  assert.equal(shouldExcludeFileForGitHub(".env.example"), false);
  assert.equal(shouldExcludeFileForGitHub("sqlite.db"), true);
  assert.equal(shouldExcludeFileForGitHub("node_modules/next/index.js"), true);
  assert.equal(shouldExcludeFileForGitHub(".git/HEAD"), true);
  assert.equal(shouldExcludeFileForGitHub("src/app/page.tsx"), false);
});

test("normalizePengurusEmail mendukung username singkat maupun email penuh", () => {
  assert.equal(normalizePengurusEmail("admin"), "admin@rumahquran.com");
  assert.equal(normalizePengurusEmail(" Admin@AlHidayah.rq "), "admin@alhidayah.rq");
  assert.equal(normalizePengurusEmail(""), "");
});

test("kiosk, portal keuangan, dan route feature matching bekerja akurat", () => {
  // Default kiosk = /pindai-qr, fallback ke /absensi/manual lalu /pindai-wajah, lalu null
  assert.equal(getFirstUnlockedKioskPath([]), "/pindai-qr");
  assert.equal(getFirstUnlockedKioskPath(["kiosk.qr"]), "/absensi/manual");
  assert.equal(getFirstUnlockedKioskPath(["kiosk.qr", "kiosk.manual"]), "/pindai-wajah");
  assert.equal(getFirstUnlockedKioskPath(["kiosk.qr", "kiosk.manual", "kiosk.wajah"]), null);

  // Keuangan & Portal Ortu Keuangan checks
  const absensiDasar = PACKAGE_PRESETS.find((p) => p.id === "absensi_dasar");
  assert.ok(absensiDasar);
  assert.equal(areAllFeaturesLocked(absensiDasar.lockedFeatures, KEUANGAN_FEATURE_KEYS), true);
  assert.equal(areAllFeaturesLocked(absensiDasar.lockedFeatures, PORTAL_ORTU_KEUANGAN_FEATURES), true);
  assert.equal(isAnyFeatureUnlocked(absensiDasar.lockedFeatures, PORTAL_ORTU_KEUANGAN_FEATURES), false);

  // Partial unlock keuangan masih membuka group
  assert.equal(isAnyFeatureUnlocked(["keuangan.pembayaran"], PORTAL_ORTU_KEUANGAN_FEATURES), true);
  assert.equal(areAllFeaturesLocked(["keuangan.pembayaran"], PORTAL_ORTU_KEUANGAN_FEATURES), false);

  // Matching route path (termasuk nested dan tenant slug)
  assert.equal(getFeatureForRoutePath("/poin/santri-123"), "laporan.poin");
  assert.equal(getFeatureForRoutePath("/admin-keuangan/pembayaran?tab=kas"), "keuangan.pembayaran");
  assert.equal(getFeatureForRoutePath("/l/rq-alhidayah/portal-ortu/keuangan"), "portal.ortu");
  assert.equal(getFeatureForRoutePath("/dashboard"), null);

  // Tenant-scoped login path
  assert.equal(prefixTenantPath("/login", "/l/al-ikhlas"), "/l/al-ikhlas/login");
  assert.equal(prefixTenantPath("/login", ""), "/login");
});
