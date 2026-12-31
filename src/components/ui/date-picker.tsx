"use client"

import * as React from "react"
import { format, isValid, parse } from "date-fns"
import { Calendar as CalendarIcon } from "lucide-react"
import { id } from "date-fns/locale"

import { cn } from "@/lib/utils"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Input } from "@/components/ui/input"

export function DatePicker({
  date,
  setDate,
  placeholder = "DD/MM/YYYY",
  name,
  containerClassName,
  inputClassName,
  buttonClassName,
}: {
  date: Date | undefined
  setDate: (date: Date | undefined) => void
  placeholder?: string
  name?: string
  containerClassName?: string
  inputClassName?: string
  buttonClassName?: string
}) {
  const formattedExternal = date && isValid(date) ? format(date, "dd/MM/yyyy") : ""
  const [editingValue, setEditingValue] = React.useState<string | null>(null)
  const [isPopoverOpen, setIsPopoverOpen] = React.useState(false)

  const displayValue = editingValue !== null ? editingValue : formattedExternal

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value
    const isDeleting = val.length < displayValue.length

    val = val.replace(/[^0-9/]/g, "")

    if (!isDeleting) {
      const digitsOnly = val.replace(/[^0-9]/g, "")
      if (digitsOnly.length > 2 && digitsOnly.length <= 4) {
        val = digitsOnly.slice(0, 2) + "/" + digitsOnly.slice(2)
      } else if (digitsOnly.length > 4) {
        val = digitsOnly.slice(0, 2) + "/" + digitsOnly.slice(2, 4) + "/" + digitsOnly.slice(4, 8)
      }
    }

    setEditingValue(val)

    if (val.length === 10) {
      const parsed = parse(val, "dd/MM/yyyy", new Date())
      if (isValid(parsed) && parsed.getFullYear() > 1900 && parsed.getFullYear() < 2100) {
        setDate(parsed)
      } else {
        setDate(undefined)
      }
    } else if (val === "") {
      setDate(undefined)
    }
  }

  const handleBlur = () => {
    setEditingValue(null)
    if (editingValue && editingValue.length === 10) {
      const parsed = parse(editingValue, "dd/MM/yyyy", new Date())
      if (!isValid(parsed) || parsed.getFullYear() <= 1900 || parsed.getFullYear() >= 2100) {
        setDate(undefined)
      }
    }
  }

  const handleCalendarSelect = (selectedDate: Date | undefined) => {
    setDate(selectedDate)
    setEditingValue(null)
    setIsPopoverOpen(false)
  }

  return (
    <div className={cn("relative flex items-center w-full", containerClassName)}>
      {name && <input type="hidden" name={name} value={date && isValid(date) ? format(date, "yyyy-MM-dd") : ""} />}

      <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn("absolute left-3 text-slate-500 hover:text-slate-700 z-10 transition-colors", buttonClassName)}
            aria-label="Pilih tanggal"
          >
            <CalendarIcon className="h-4 w-4" />
          </button>
        </PopoverTrigger>
        <Input
          type="text"
          inputMode="numeric"
          maxLength={10}
          placeholder={placeholder}
          value={displayValue}
          onChange={handleInputChange}
          onBlur={handleBlur}
          className={cn("pl-10 w-full bg-white h-10 border-input", inputClassName)}
        />
        <PopoverContent className="w-auto p-0 z-[200]" align="start">
          <Calendar
            mode="single"
            selected={date}
            onSelect={handleCalendarSelect}
            initialFocus
            locale={id}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}
