import { CountryPicker } from '../components/CountryPicker.jsx'

export function SettingsPage({ country, onSaved, show }) {
  return (
    <section>
      <h2>Settings</h2>
      <CountryPicker current={country} onSaved={onSaved} show={show} />
    </section>
  )
}
