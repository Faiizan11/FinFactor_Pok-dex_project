import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

// Versioned API path used by the frontend. In development, Vite proxy
// routes this to the backend at http://localhost:5000 (see vite.config.js)
const API_BASE = '/api/v1'

// Simple debounce hook to limit how often we call the suggest API
function useDebounce(value, delay = 250) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])
  return debounced
}

// Visual component to render a stat with a progress bar
function StatBar({ name, value }) {
  const pct = Math.min(100, Math.round((value / 150) * 100))
  return (
    <div className="statRow">
      <div className="statName">{name}</div>
      <div className="statBarWrap">
        <div className="statBar" style={{ width: `${pct}%` }} />
      </div>
      <div style={{ width: 40, textAlign: 'right' }}>{value}</div>
    </div>
  )
}

function App() {
  // UI state: query, suggestions, selected Pokémon, loading states, and errors
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState([])
  const [loadingSuggest, setLoadingSuggest] = useState(false)
  const [pokemon, setPokemon] = useState(null)
  const [loadingPokemon, setLoadingPokemon] = useState(false)
  const [error, setError] = useState('')
  const debouncedQuery = useDebounce(query, 200)
  const inputRef = useRef(null)

  // Fetch suggestions when the user types, debounced
  useEffect(() => {
    if (!debouncedQuery) { setSuggestions([]); return }
    setLoadingSuggest(true)
    fetch(`${API_BASE}/suggest?q=${encodeURIComponent(debouncedQuery)}`)
      .then(r => r.json())
      .then(j => setSuggestions(j.results || []))
      .catch(() => setSuggestions([]))
      .finally(() => setLoadingSuggest(false))
  }, [debouncedQuery])

  // Fetch a Pokémon by name (or id) and update the detail panel
  function search(name) {
    if (!name) return
    setLoadingPokemon(true)
    setError('')
    fetch(`${API_BASE}/pokemon/${encodeURIComponent(name)}`)
      .then(r => r.json())
      .then(j => {
        if (j.success) setPokemon(j.data)
        else throw new Error(j.error || 'Failed')
      })
      .catch(err => setError(err.message || 'Error'))
      .finally(() => setLoadingPokemon(false))
  }

  // Choose the best available sprite URL (official artwork preferred)
  const spriteUrl = useMemo(() => {
    if (!pokemon?.sprites) return ''
    return (
      pokemon.sprites.other?.['official-artwork']?.front_default ||
      pokemon.sprites.front_default || ''
    )
  }, [pokemon])

  return (
    <div className="container">
      <div className="header">
        <div className="brand">FinFactor Pokédex</div>
      </div>

      {/* Search box with suggestions dropdown */}
      <div className="searchBox">
        <input
          ref={inputRef}
          className="searchInput"
          placeholder="Search Pokémon by name (e.g., pikachu)"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') search(query) }}
        />
        {suggestions.length > 0 && (
          <div className="suggest">
            {suggestions.map(s => (
              <div
                key={s}
                className="suggestItem"
                onClick={() => { setQuery(s); setSuggestions([]); search(s) }}
              >{s}</div>
            ))}
          </div>
        )}
      </div>

      {/* Search button (you can also press Enter) */}
      <div style={{ marginTop: 10 }}>
        <button className="badge" onClick={() => search(query)} disabled={!query || loadingPokemon}>
          {loadingPokemon ? 'Searching…' : 'Search'}
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="card" style={{ borderColor: 'var(--danger)' }}>
          {error}
        </div>
      )}

      {/* Pokémon details */}
      {pokemon && (
        <div className="grid">
          <div className="card">
            <div className="cardTitle">{pokemon.name} #{pokemon.id}</div>
            {spriteUrl && <img className="sprite" src={spriteUrl} alt={pokemon.name} />}
            <div className="badges" style={{ marginTop: 12 }}>
              {pokemon.types.map(t => (
                <span key={t} className="badge type">{t}</span>
              ))}
            </div>
            <div className="badges" style={{ marginTop: 12 }}>
              {pokemon.abilities.map(a => (
                <span key={a.name} className="badge ability">{a.name}{a.is_hidden ? ' (hidden)' : ''}</span>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="cardTitle">Attributes</div>
            <div className="kv">
              <div className="kvLabel">Height</div>
              <div className="kvValue">{pokemon.height} dm</div>
              <div className="kvLabel">Weight</div>
              <div className="kvValue">{pokemon.weight} hg</div>
            </div>

            <div className="cardTitle" style={{ marginTop: 14 }}>Base Stats</div>
            {pokemon.stats.map(s => (
              <StatBar key={s.name} name={s.name} value={s.base_stat} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default App
