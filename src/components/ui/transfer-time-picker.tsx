"use client";

interface TransferTimePickerProps {
  value: string; // Format HH:mm:ss
  onChange: (value: string) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES_SECONDS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

export function getCurrentWibTimeHms(): string {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  return formatter.format(new Date());
}

export function TransferTimePicker({ value, onChange }: TransferTimePickerProps) {
  const parts = value.split(":");
  const hour = parts[0]?.padStart(2, "0") || "00";
  const minute = parts[1]?.padStart(2, "0") || "00";
  const second = parts[2]?.padStart(2, "0") || "00";

  const update = (h: string, m: string, s: string) => {
    onChange(`${h}:${m}:${s}`);
  };

  const selectClass =
    "w-full h-10 px-2 rounded-lg border border-slate-300 bg-white text-center font-mono text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500";

  return (
    <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-1.5">
      <div className="flex flex-col gap-0.5">
        <select
          aria-label="Jam transfer"
          value={hour}
          onChange={(e) => update(e.target.value, minute, second)}
          className={selectClass}
        >
          {HOURS.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <span className="text-[10px] text-center text-slate-400">Jam</span>
      </div>

      <span className="font-bold text-slate-400 -mt-4">:</span>

      <div className="flex flex-col gap-0.5">
        <select
          aria-label="Menit transfer"
          value={minute}
          onChange={(e) => update(hour, e.target.value, second)}
          className={selectClass}
        >
          {MINUTES_SECONDS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <span className="text-[10px] text-center text-slate-400">Menit</span>
      </div>

      <span className="font-bold text-slate-400 -mt-4">:</span>

      <div className="flex flex-col gap-0.5">
        <select
          aria-label="Detik transfer"
          value={second}
          onChange={(e) => update(hour, minute, e.target.value)}
          className={selectClass}
        >
          {MINUTES_SECONDS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <span className="text-[10px] text-center text-slate-400">Detik</span>
      </div>
    </div>
  );
}
