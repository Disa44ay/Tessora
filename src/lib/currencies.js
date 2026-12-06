// Starter list from ARCHITECTURE.md. To add a country, add a row here.
// `minor` is the number of minor-unit digits (2 for cents, 0 for yen).
export const CURRENCIES = [
  { country: 'Bangladesh', code: 'BDT', minor: 2 },
  { country: 'India', code: 'INR', minor: 2 },
  { country: 'Pakistan', code: 'PKR', minor: 2 },
  { country: 'United States', code: 'USD', minor: 2 },
  { country: 'Canada', code: 'CAD', minor: 2 },
  { country: 'Australia', code: 'AUD', minor: 2 },
  { country: 'United Kingdom', code: 'GBP', minor: 2 },
  { country: 'Euro area', code: 'EUR', minor: 2 },
  { country: 'United Arab Emirates', code: 'AED', minor: 2 },
  { country: 'Saudi Arabia', code: 'SAR', minor: 2 },
  { country: 'Malaysia', code: 'MYR', minor: 2 },
  { country: 'Japan', code: 'JPY', minor: 0 },
]

export function currencyFor(country) {
  return CURRENCIES.find((c) => c.country === country)?.code
}

export function minorDigits(code) {
  return CURRENCIES.find((c) => c.code === code)?.minor
}
