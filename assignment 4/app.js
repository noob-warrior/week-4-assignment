const storageKey = "assignment4-currency-preferences"
const apiRoot = "https://api.frankfurter.dev/v1"

const starterCurrencies = {
  USD: "US Dollar",
  INR: "Indian Rupee",
  EUR: "Euro",
  GBP: "British Pound",
  JPY: "Japanese Yen",
  AUD: "Australian Dollar",
  CAD: "Canadian Dollar",
  SGD: "Singapore Dollar",
  AED: "UAE Dirham"
}

function loadPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    if (saved?.from && saved?.to) {
      return saved
    }
  } catch (error) {}

  return { from: "USD", to: "INR" }
}

function savePreferences(preferences) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(preferences))
  } catch (error) {}
}

function sortCurrencyEntries(currencies) {
  return Object.entries(currencies).sort((first, second) =>
    first[0].localeCompare(second[0])
  )
}

function formatRefreshTime() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  })
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }

    return map[character]
  })
}

async function requestCurrencies() {
  const response = await fetch(`${apiRoot}/currencies`)
  if (!response.ok) {
    throw new Error("currency list")
  }

  return response.json()
}

async function requestRates(base) {
  const response = await fetch(`${apiRoot}/latest?base=${base}`)
  if (!response.ok) {
    throw new Error(`status ${response.status}`)
  }

  return response.json()
}

function bootReactApp() {
  const { createContext, memo, useContext, useEffect, useMemo, useState } = React
  const h = React.createElement
  const PreferenceContext = createContext(null)

  function PreferenceProvider({ children }) {
    const [preferences, setPreferences] = useState(loadPreferences)

    useEffect(() => {
      savePreferences(preferences)
    }, [preferences])

    return h(
      PreferenceContext.Provider,
      { value: { preferences, setPreferences } },
      children
    )
  }

  function usePreferences() {
    return useContext(PreferenceContext)
  }

  const SavedPair = memo(function SavedPair() {
    const { preferences } = usePreferences()

    return h(
      "div",
      { className: "pill" },
      `Saved default pair: ${preferences.from} to ${preferences.to}`
    )
  })

  const ResultPanel = memo(function ResultPanel({
    loading,
    amount,
    fromCurrency,
    toCurrency,
    convertedAmount,
    hasRate,
    rateText,
    rateDate,
    lastUpdated
  }) {
    return h(
      "section",
      { className: "card result-card" },
      h(
        "div",
        null,
        h("h2", null, "Converted Output"),
        h(
          "p",
          { className: "status" },
          "Live value updates as soon as you change the amount or currency pair."
        )
      ),
      h(
        "div",
        { className: "result-amount" },
        h("span", null, "Current result"),
        h(
          "strong",
          null,
          loading
            ? "Loading..."
            : hasRate && convertedAmount
              ? `${convertedAmount} ${toCurrency}`
              : "--"
        ),
        h(
          "p",
          { className: "helper-text" },
          `${amount || 0} ${fromCurrency} converts to ${toCurrency}`
        )
      ),
      h(
        "div",
        { className: "rate-line" },
        h("strong", null, rateText)
      ),
      h(
        "div",
        { className: "meta-strip" },
        h(
          "div",
          { className: "meta-card" },
          h("span", null, "Rate date"),
          h("strong", null, rateDate || "--")
        ),
        h(
          "div",
          { className: "meta-card" },
          h("span", null, "Last refresh"),
          h("strong", null, lastUpdated || "Waiting...")
        )
      )
    )
  })

  function App() {
    const { preferences, setPreferences } = usePreferences()
    const [amount, setAmount] = useState("1")
    const [fromCurrency, setFromCurrency] = useState(preferences.from)
    const [toCurrency, setToCurrency] = useState(preferences.to)
    const [currencies, setCurrencies] = useState(starterCurrencies)
    const [rates, setRates] = useState({})
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [error, setError] = useState("")
    const [rateDate, setRateDate] = useState("")
    const [lastUpdated, setLastUpdated] = useState("")

    useEffect(() => {
      requestCurrencies()
        .then((data) => setCurrencies(data))
        .catch(() => {})
    }, [])

    useEffect(() => {
      let active = true

      async function fetchRates(isRefresh = false) {
        if (!isRefresh) {
          setLoading(true)
          setRates({ [fromCurrency]: 1 })
        }

        setRefreshing(isRefresh)
        setError("")

        try {
          const data = await requestRates(fromCurrency)
          if (!active) {
            return
          }

          setRates({ [fromCurrency]: 1, ...data.rates })
          setRateDate(data.date || "")
          setLastUpdated(formatRefreshTime())
        } catch (error) {
          if (!active) {
            return
          }

          setError("Couldn't load live exchange rates right now. Please try again.")
        } finally {
          if (active) {
            setLoading(false)
            setRefreshing(false)
          }
        }
      }

      fetchRates()

      const refreshTimer = setInterval(() => {
        fetchRates(true)
      }, 300000)

      return () => {
        active = false
        clearInterval(refreshTimer)
      }
    }, [fromCurrency])

    useEffect(() => {
      setPreferences((current) => {
        if (current.from === fromCurrency && current.to === toCurrency) {
          return current
        }

        return { from: fromCurrency, to: toCurrency }
      })
    }, [fromCurrency, toCurrency, setPreferences])

    const options = useMemo(() => sortCurrencyEntries(currencies), [currencies])
    const numericAmount = Number(amount)

    const currentRate = useMemo(() => {
      if (fromCurrency === toCurrency) {
        return 1
      }

      return rates[toCurrency] || 0
    }, [fromCurrency, rates, toCurrency])

    const convertedAmount = useMemo(() => {
      if (amount === "" || !Number.isFinite(numericAmount) || !currentRate) {
        return ""
      }

      return (numericAmount * currentRate).toFixed(2)
    }, [amount, currentRate, numericAmount])

    const statusText = useMemo(() => {
      if (error) {
        return "Could not reach the API"
      }

      if (loading) {
        return "Loading rates..."
      }

      if (refreshing) {
        return "Refreshing..."
      }

      return "Live data ready"
    }, [error, loading, refreshing])

    const rateText = useMemo(() => {
      if (loading) {
        return "Fetching the latest exchange rate..."
      }

      if (!currentRate) {
        return "Rate unavailable for this currency pair."
      }

      return `1 ${fromCurrency} = ${currentRate.toFixed(4)} ${toCurrency}`
    }, [currentRate, fromCurrency, loading, toCurrency])

    function fetchAgain() {
      setLoading(true)
      setRefreshing(false)
      setError("")

      requestRates(fromCurrency)
        .then((data) => {
          setRates({ [fromCurrency]: 1, ...data.rates })
          setRateDate(data.date || "")
          setLastUpdated(formatRefreshTime())
        })
        .catch(() => {
          setError("Couldn't load live exchange rates right now. Please try again.")
        })
        .finally(() => {
          setLoading(false)
        })
    }

    function buildOptionNodes(prefix) {
      return options.map(([code, name]) =>
        h("option", { key: `${prefix}-${code}`, value: code }, `${code} - ${name}`)
      )
    }

    return h(
      "main",
      { className: "page" },
      h(
        "section",
        { className: "hero" },
        h("h1", null, "Real-Time Currency Converter"),
        h(
          "p",
          null,
          "A small React app that fetches live exchange rates, updates converted values instantly, and remembers the last currency pair you used."
        ),
        h(
          "div",
          { className: "info-row" },
          h("div", { className: "pill" }, "Auto refresh every 5 minutes"),
          h(SavedPair)
        )
      ),
      h(
        "section",
        { className: "layout" },
        h(
          "section",
          { className: "card" },
          h("h2", null, "Convert Currency"),
          h(
            "div",
            { className: "field-grid" },
            h(
              "div",
              { className: "field" },
              h("label", { htmlFor: "amount" }, "Amount"),
              h("input", {
                id: "amount",
                type: "number",
                min: "0",
                step: "0.01",
                value: amount,
                onChange: (event) => setAmount(event.target.value),
                placeholder: "Enter amount"
              })
            ),
            h(
              "div",
              { className: "field-grid two-up" },
              h(
                "div",
                { className: "field" },
                h("label", { htmlFor: "fromCurrency" }, "From"),
                h(
                  "select",
                  {
                    id: "fromCurrency",
                    value: fromCurrency,
                    onChange: (event) => setFromCurrency(event.target.value)
                  },
                  buildOptionNodes("from")
                )
              ),
              h(
                "div",
                { className: "field" },
                h("label", { htmlFor: "toCurrency" }, "To"),
                h(
                  "select",
                  {
                    id: "toCurrency",
                    value: toCurrency,
                    onChange: (event) => setToCurrency(event.target.value)
                  },
                  buildOptionNodes("to")
                )
              )
            )
          ),
          h(
            "div",
            { className: "swap-row" },
            h(
              "button",
              {
                className: "swap-button",
                type: "button",
                onClick: () => {
                  setFromCurrency(toCurrency)
                  setToCurrency(fromCurrency)
                }
              },
              "Swap currencies"
            )
          ),
          h(
            "div",
            { className: "meta-strip" },
            h(
              "div",
              { className: "meta-card" },
              h("span", null, "API source"),
              h("strong", null, "Frankfurter API")
            ),
            h(
              "div",
              { className: "meta-card" },
              h("span", null, "Status"),
              h("strong", null, statusText)
            )
          ),
          error
            ? h(
                "div",
                { className: "error-box" },
                h("strong", null, "Something went wrong."),
                h("p", { className: "helper-text" }, error),
                h(
                  "button",
                  {
                    className: "retry-button",
                    type: "button",
                    onClick: fetchAgain
                  },
                  "Try again"
                )
              )
            : null,
          h(
            "p",
            { className: "helper-text" },
            "Rates are fetched from ",
            h(
              "a",
              {
                className: "source-link",
                href: "https://frankfurter.dev/",
                target: "_blank",
                rel: "noreferrer"
              },
              "Frankfurter"
            ),
            " when the page loads and then refreshed in the background."
          )
        ),
        h(ResultPanel, {
          loading,
          amount,
          fromCurrency,
          toCurrency,
          convertedAmount,
          hasRate: Boolean(currentRate),
          rateText,
          rateDate,
          lastUpdated
        })
      )
    )
  }

  const root = ReactDOM.createRoot(document.getElementById("root"))
  root.render(h(PreferenceProvider, null, h(App)))
}

function bootFallbackApp() {
  const root = document.getElementById("root")
  const preferences = loadPreferences()

  const state = {
    amount: "1",
    fromCurrency: preferences.from,
    toCurrency: preferences.to,
    currencies: { ...starterCurrencies },
    rates: {},
    loading: true,
    refreshing: false,
    error: "",
    rateDate: "",
    lastUpdated: ""
  }

  function currentRate() {
    if (state.fromCurrency === state.toCurrency) {
      return 1
    }

    return state.rates[state.toCurrency] || 0
  }

  function convertedAmount() {
    const numericAmount = Number(state.amount)

    if (state.amount === "" || !Number.isFinite(numericAmount) || !currentRate()) {
      return ""
    }

    return (numericAmount * currentRate()).toFixed(2)
  }

  function statusText() {
    if (state.error) {
      return "Could not reach the API"
    }

    if (state.loading) {
      return "Loading rates..."
    }

    if (state.refreshing) {
      return "Refreshing..."
    }

    return "Live data ready"
  }

  function rateText() {
    if (state.loading) {
      return "Fetching the latest exchange rate..."
    }

    if (!currentRate()) {
      return "Rate unavailable for this currency pair."
    }

    return `1 ${state.fromCurrency} = ${currentRate().toFixed(4)} ${state.toCurrency}`
  }

  function optionMarkup() {
    return sortCurrencyEntries(state.currencies)
      .map(([code, name]) => {
        const selectedFrom = code === state.fromCurrency ? " selected" : ""
        const selectedTo = code === state.toCurrency ? " selected" : ""

        return {
          from: `<option value="${escapeHtml(code)}"${selectedFrom}>${escapeHtml(code)} - ${escapeHtml(name)}</option>`,
          to: `<option value="${escapeHtml(code)}"${selectedTo}>${escapeHtml(code)} - ${escapeHtml(name)}</option>`
        }
      })
      .reduce(
        (collection, option) => {
          collection.from += option.from
          collection.to += option.to
          return collection
        },
        { from: "", to: "" }
      )
  }

  function render() {
    const options = optionMarkup()
    const liveValue = convertedAmount()

    root.innerHTML = `
      <main class="page">
        <section class="hero">
          <h1>Real-Time Currency Converter</h1>
          <p>A small currency converter that fetches live exchange rates, updates converted values instantly, and remembers the last currency pair you used.</p>
          <div class="info-row">
            <div class="pill">Auto refresh every 5 minutes</div>
            <div class="pill">Saved default pair: ${escapeHtml(state.fromCurrency)} to ${escapeHtml(state.toCurrency)}</div>
          </div>
        </section>

        <section class="layout">
          <section class="card">
            <h2>Convert Currency</h2>

            <div class="field-grid">
              <div class="field">
                <label for="amount">Amount</label>
                <input id="amount" type="number" min="0" step="0.01" value="${escapeHtml(state.amount)}" placeholder="Enter amount" />
              </div>

              <div class="field-grid two-up">
                <div class="field">
                  <label for="fromCurrency">From</label>
                  <select id="fromCurrency">${options.from}</select>
                </div>

                <div class="field">
                  <label for="toCurrency">To</label>
                  <select id="toCurrency">${options.to}</select>
                </div>
              </div>
            </div>

            <div class="swap-row">
              <button class="swap-button" id="swapButton" type="button">Swap currencies</button>
            </div>

            <div class="meta-strip">
              <div class="meta-card">
                <span>API source</span>
                <strong>Frankfurter API</strong>
              </div>
              <div class="meta-card">
                <span>Status</span>
                <strong>${escapeHtml(statusText())}</strong>
              </div>
            </div>

            ${
              state.error
                ? `
                  <div class="error-box">
                    <strong>Something went wrong.</strong>
                    <p class="helper-text">${escapeHtml(state.error)}</p>
                    <button class="retry-button" id="retryButton" type="button">Try again</button>
                  </div>
                `
                : ""
            }

            <p class="helper-text">
              Rates are fetched from
              <a class="source-link" href="https://frankfurter.dev/" target="_blank" rel="noreferrer">Frankfurter</a>
              when the page loads and then refreshed in the background.
            </p>
          </section>

          <section class="card result-card">
            <div>
              <h2>Converted Output</h2>
              <p class="status">Live value updates as soon as you change the amount or currency pair.</p>
            </div>

            <div class="result-amount">
              <span>Current result</span>
              <strong>${state.loading ? "Loading..." : liveValue ? `${escapeHtml(liveValue)} ${escapeHtml(state.toCurrency)}` : "--"}</strong>
              <p class="helper-text">${escapeHtml(state.amount || 0)} ${escapeHtml(state.fromCurrency)} converts to ${escapeHtml(state.toCurrency)}</p>
            </div>

            <div class="rate-line">
              <strong>${escapeHtml(rateText())}</strong>
            </div>

            <div class="meta-strip">
              <div class="meta-card">
                <span>Rate date</span>
                <strong>${escapeHtml(state.rateDate || "--")}</strong>
              </div>
              <div class="meta-card">
                <span>Last refresh</span>
                <strong>${escapeHtml(state.lastUpdated || "Waiting...")}</strong>
              </div>
            </div>
          </section>
        </section>
      </main>
    `

    root.querySelector("#amount").addEventListener("input", (event) => {
      state.amount = event.target.value
      render()
    })

    root.querySelector("#fromCurrency").addEventListener("change", async (event) => {
      state.fromCurrency = event.target.value
      savePreferences({ from: state.fromCurrency, to: state.toCurrency })
      render()
      await fetchRates()
    })

    root.querySelector("#toCurrency").addEventListener("change", (event) => {
      state.toCurrency = event.target.value
      savePreferences({ from: state.fromCurrency, to: state.toCurrency })
      render()
    })

    root.querySelector("#swapButton").addEventListener("click", async () => {
      const nextFrom = state.toCurrency
      state.toCurrency = state.fromCurrency
      state.fromCurrency = nextFrom
      savePreferences({ from: state.fromCurrency, to: state.toCurrency })
      render()
      await fetchRates()
    })

    const retryButton = root.querySelector("#retryButton")
    if (retryButton) {
      retryButton.addEventListener("click", async () => {
        await fetchRates()
      })
    }
  }

  async function fetchCurrencies() {
    try {
      state.currencies = await requestCurrencies()
      render()
    } catch (error) {}
  }

  async function fetchRates(isRefresh = false) {
    if (!isRefresh) {
      state.loading = true
      state.rates = { [state.fromCurrency]: 1 }
    }

    state.refreshing = isRefresh
    state.error = ""
    render()

    try {
      const data = await requestRates(state.fromCurrency)
      state.rates = { [state.fromCurrency]: 1, ...data.rates }
      state.rateDate = data.date || ""
      state.lastUpdated = formatRefreshTime()
    } catch (error) {
      state.error = "Couldn't load live exchange rates right now. Please try again."
    } finally {
      state.loading = false
      state.refreshing = false
      render()
    }
  }

  savePreferences({ from: state.fromCurrency, to: state.toCurrency })
  render()
  fetchCurrencies()
  fetchRates()
  setInterval(() => {
    fetchRates(true)
  }, 300000)
}

if (window.React && window.ReactDOM) {
  bootReactApp()
} else {
  bootFallbackApp()
}
