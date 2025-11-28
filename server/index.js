// FinFactor Pokédex API Server
// - Serves REST endpoints under /api/v1
// - Fetches data from PokéAPI and caches responses with LRU + TTL
// - Designed for local execution and extensibility
const express = require('express')
// Remove node-fetch import; Node 18+ has global fetch
// const fetch = require('node-fetch')
const cors = require('cors')
const morgan = require('morgan')
const { LRUCache } = require('lru-cache')

const app = express()
const PORT = process.env.PORT || 5000
// The frontend origin allowed to access the API (change via env CLIENT_ORIGIN)
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173'
// Versioned API base path for forward compatibility
const API_BASE_PATH = '/api/v1'

// Middlewares
app.use(cors({ origin: CLIENT_ORIGIN }))
app.use(express.json())
app.use(morgan('dev'))

// Cache configuration: max entries and TTL via env
// - CACHE_MAX: maximum number of cached entries
// - CACHE_TTL_MS: time-to-live in milliseconds
const CACHE_MAX = parseInt(process.env.CACHE_MAX || '500', 10) // max number of cached entries
const CACHE_TTL_MS = parseInt(process.env.CACHE_TTL_MS || String(1000 * 60 * 10), 10) // default 10 minutes TTL
const cache = new LRUCache({
  max: CACHE_MAX,
  ttl: CACHE_TTL_MS,
  allowStale: false,
  updateAgeOnGet: true,
})

const POKE_API_BASE = 'https://pokeapi.co/api/v2'

// Fetch helper with cache: checks LRU cache first, otherwise calls upstream and caches the JSON response
async function fetchWithCache(key, url) {
  const cached = cache.get(key)
  if (cached) return cached
  const res = await fetch(url)
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Upstream error ${res.status}: ${text}`)
  }
  const data = await res.json()
  cache.set(key, data)
  return data
}

// Transform raw PokéAPI data into a concise shape with interesting attributes for the UI
function shapePokemon(poke) {
  return {
    id: poke.id,
    name: poke.name,
    height: poke.height, // decimeters
    weight: poke.weight, // hectograms
    sprites: poke.sprites,
    types: poke.types.map(t => t.type.name),
    abilities: poke.abilities.map(a => ({
      name: a.ability.name,
      is_hidden: a.is_hidden,
    })),
    stats: poke.stats.map(s => ({
      name: s.stat.name,
      base_stat: s.base_stat,
    })),
  }
}

// GET /api/v1/pokemon/:idOrName - fetch Pokémon details by name or ID
app.get(`${API_BASE_PATH}/pokemon/:idOrName`, async (req, res) => {
  const idOrName = req.params.idOrName.toLowerCase()
  try {
    const data = await fetchWithCache(
      `pokemon:${idOrName}`,
      `${POKE_API_BASE}/pokemon/${encodeURIComponent(idOrName)}`
    )
    res.json({ success: true, data: shapePokemon(data) })
  } catch (err) {
    // 502: upstream error from vendor API
    res.status(502).json({ success: false, error: err.message })
  }
})

// GET /api/v1/suggest?q= - suggest names by partial match (local cached list)
app.get(`${API_BASE_PATH}/suggest`, async (req, res) => {
  const q = (req.query.q || '').toLowerCase().trim()
  if (!q) return res.json({ success: true, results: [] })
  try {
    // Cache full list once; subsequent queries use cached results and filter locally
    const list = await fetchWithCache(
      'pokemon:list:10000',
      `${POKE_API_BASE}/pokemon?limit=10000`
    )
    const results = (list.results || [])
      .filter(it => it.name.includes(q))
      .slice(0, 10)
      .map(it => it.name)
    res.json({ success: true, results })
  } catch (err) {
    res.status(502).json({ success: false, error: err.message })
  }
})

// Health check
app.get(`${API_BASE_PATH}/health`, (req, res) => {
  res.json({ status: 'ok' })
})

// Generic error handler
app.use((err, req, res, next) => {
  console.error(err)
  res.status(500).json({ success: false, error: 'Internal Server Error' })
})

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})