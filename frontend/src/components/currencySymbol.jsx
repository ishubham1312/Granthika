import React from 'react'
import { Autocomplete, TextField } from '@mui/material'

/**
 * Currency symbols with the words a user is likely to type. Typing "Rs" narrows
 * the list to the rupee, "d" to the dollar, and so on; picking one drops the
 * symbol into the price field itself.
 */
export const CURRENCY_SYMBOLS = [
  { symbol: '\u20b9', name: 'Rupees', code: 'INR', aliases: ['rs', 'r', 'rupee', 'rupees', 'inr', 'india', 'indian'] },
  { symbol: '$', name: 'Dollar', code: 'USD', aliases: ['d', 'do', 'dol', 'dollar', 'dollars', 'usd', 'us', 'usa'] },
  { symbol: '\u20ac', name: 'Euro', code: 'EUR', aliases: ['e', 'eu', 'eur', 'euro', 'euros'] },
  { symbol: '\u00a3', name: 'Pound', code: 'GBP', aliases: ['p', 'po', 'pound', 'pounds', 'gbp', 'sterling', 'uk'] },
  { symbol: '\u00a5', name: 'Yen', code: 'JPY', aliases: ['y', 'ye', 'yen', 'jpy', 'japan'] },
]

export function filterCurrencies(query) {
  const text = String(query || '').trim().toLowerCase()
  if (!text) return CURRENCY_SYMBOLS
  return CURRENCY_SYMBOLS.filter((item) => {
    if (item.symbol === query) return true
    if (item.code.toLowerCase().startsWith(text)) return true
    if (item.name.toLowerCase().startsWith(text)) return true
    return item.aliases.some((alias) => alias.startsWith(text))
  })
}

export function currencyEntry(symbol) {
  return CURRENCY_SYMBOLS.find((item) => item.symbol === symbol) || null
}

/**
 * The amount the database gets: digits, one decimal point and an optional sign.
 * The symbol a user picked stays in the field for display only.
 */
export function priceNumber(text) {
  const raw = String(text == null ? '' : text).replace(/[^0-9.-]/g, '')
  if (!raw) return ''
  const negative = raw.startsWith('-')
  const digits = raw.replace(/-/g, '')
  const dot = digits.indexOf('.')
  if (dot === -1) return `${negative ? '-' : ''}${digits}`
  const whole = digits.slice(0, dot) || '0'
  const fraction = digits.slice(dot + 1).replace(/\./g, '')
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`
}

/** Turns a plain value into the change event shape the page `set('key')` handlers expect. */
export const asChangeEvent = (value) => ({ target: { value } })

/**
 * One price field. Type "R", "dol", "eu", "pound" or "yen" and pick a suggestion:
 * the symbol is inserted in front of the amount, giving "₹ 123.45".
 */
export function CurrencyPriceInput({
  value,
  onChange,
  onCurrency,
  label = 'Price',
  hideLabel = false,
  disabled = false,
  placeholder,
  sx,
  autoFocus = false,
}) {
  const text = value == null ? '' : String(value)
  return (
    <Autocomplete
      className="book-currency-price"
      freeSolo
      selectOnFocus={false}
      handleHomeEndKeys
      size="small"
      options={CURRENCY_SYMBOLS}
      value={null}
      inputValue={text}
      onInputChange={(event, next, reason) => {
        if (reason === 'input') onChange(next)
      }}
      onChange={(event, next) => {
        if (next && typeof next === 'object') {
          if (onCurrency) onCurrency(next)
          onChange(`${next.symbol} `)
        }
      }}
      onBlur={() => {
        if (!/\d/.test(text)) onChange('')
      }}
      filterOptions={(options, { inputValue: typed }) => filterCurrencies(typed)}
      getOptionLabel={(option) => (typeof option === 'string' ? option : `${option.symbol} ${option.name}`)}
      isOptionEqualToValue={() => false}
      renderOption={(props, option) => (
        <li {...props} key={option.code}>
          <span className="currency-option-symbol">{option.symbol}</span>
          <span className="currency-option-name">{option.name}</span>
          <span className="currency-option-code">{option.code}</span>
        </li>
      )}
      disabled={disabled}
      sx={sx}
      renderInput={(params) => (
        <TextField
          {...params}
          label={hideLabel ? undefined : label}
          placeholder={placeholder}
          variant="standard"
          autoFocus={autoFocus}
          inputProps={{ ...params.inputProps, inputMode: 'decimal' }}
          sx={{
            '& .MuiInputBase-root': { height: 26, fontSize: '12.5px' },
            '& .MuiInputBase-input': { py: '3px' },
          }}
        />
      )}
    />
  )
}
