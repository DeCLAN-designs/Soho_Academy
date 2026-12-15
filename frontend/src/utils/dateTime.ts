export const APP_TIME_ZONE = 'Africa/Nairobi'

export const getTodayInAppTimeZone = (date = new Date()): string => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

export const getCurrentTimeInAppTimeZone = (date = new Date()): string => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.hour}:${values.minute}:${values.second}`
}

export const parseApiDateTime = (value: string | Date): Date => {
  if (value instanceof Date) return value
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T12:00:00+03:00`)
  // MySQL DATETIME values may arrive without an offset; they represent the
  // database session time, which is configured as Africa/Nairobi (+03:00).
  const mysqlDateTime = value.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d+)?$/)
  if (mysqlDateTime) {
    return new Date(`${mysqlDateTime[1]}T${mysqlDateTime[2]}${mysqlDateTime[3] || ''}+03:00`)
  }
  return new Date(value)
}

export const formatDateInAppTimeZone = (
  value: string | Date,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' },
): string => {
  const date = parseApiDateTime(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-KE', { ...options, timeZone: APP_TIME_ZONE }).format(date)
}

export const formatTimeInAppTimeZone = (
  value: string | Date,
  options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' },
): string => {
  if (typeof value === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(value)) {
    const time = value.length === 5 ? `${value}:00` : value
    return new Intl.DateTimeFormat('en-KE', { ...options, timeZone: APP_TIME_ZONE }).format(new Date(`1970-01-01T${time}+03:00`))
  }
  const date = parseApiDateTime(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-KE', { ...options, timeZone: APP_TIME_ZONE }).format(date)
}

export const formatDateTimeInAppTimeZone = (
  value: string | Date,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
): string => {
  const date = parseApiDateTime(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-KE', { ...options, timeZone: APP_TIME_ZONE }).format(date)
}

export const formatTimeAgoInAppTimeZone = (value: string | Date, now = new Date()): string => {
  const date = parseApiDateTime(value)
  if (Number.isNaN(date.getTime())) return 'Unknown time'
  const minutes = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 60_000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  const days = Math.floor(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'} ago`
}
