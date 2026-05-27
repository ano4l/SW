import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import {
  AlertTriangle,
  BadgeCheck,
  ClipboardCheck,
  HardDrive,
  IdCard,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react'
import virtuKeyLogo from './assets/VKT-logo.png'
import './App.css'

type Site = {
  id: string
  name: string
}

type Station = {
  id: string
  name: string
  site_id: string
}

type Reader = {
  id: string
  scanner_station_id: string
  label: string
}

type Worker = {
  id: string
  full_name: string
  person_type: 'employee' | 'subcontractor' | 'visitor'
  employee_number?: string
  organization_name?: string
  site_id?: string
  site_name?: string
  role_name?: string
  status: string
  induction_status: string
  token?: string
  valid_until?: string
  pass_status?: string
}

type ClockEvent = {
  id: string
  full_name?: string
  event_type: string
  source: string
  status: string
  recorded_at: string
  rejection_reason?: string
  warnings: Array<{ code: string; message: string }>
}

type ScanResult = {
  eventId?: string
  status: string
  eventType?: string
  reason?: string
  warnings?: Array<{ code: string; message: string }>
  worker?: {
    fullName: string
  }
}

const api = {
  async get<T>(path: string): Promise<T> {
    const res = await fetch(path)
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  },
  async post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw new Error(await res.text())
    return res.json()
  },
}

function prettyDate(value?: string) {
  if (!value) return 'No expiry'
  return new Intl.DateTimeFormat('en-ZA', {
    dateStyle: 'medium',
    timeStyle: value.includes('T') ? 'short' : undefined,
  }).format(new Date(value))
}

function personLabel(type?: string) {
  if (type === 'subcontractor') return 'Subcontractor'
  if (type === 'visitor') return 'Visitor'
  return 'Employee'
}

function cardClass(type?: string) {
  if (type === 'subcontractor') return 'virtualCard subcontractor'
  if (type === 'visitor') return 'virtualCard visitor'
  return 'virtualCard employee'
}

function App() {
  const [sites, setSites] = useState<Site[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [readers, setReaders] = useState<Reader[]>([])
  const [workers, setWorkers] = useState<Worker[]>([])
  const [events, setEvents] = useState<ClockEvent[]>([])
  const [selectedStationId, setSelectedStationId] = useState('')
  const [selectedWorkerId, setSelectedWorkerId] = useState('')
  const [scanPayload, setScanPayload] = useState('')
  const [scanResult, setScanResult] = useState<ScanResult | null>(null)
  const [qrMap, setQrMap] = useState<Record<string, string>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [isScanning, setIsScanning] = useState(false)
  const [form, setForm] = useState({
    fullName: '',
    personType: 'employee',
    employeeNumber: '',
    roleName: '',
    email: '',
    phone: '',
    validUntil: '',
  })

  const selectedStation = useMemo(
    () => stations.find((station) => station.id === selectedStationId) || stations[0],
    [selectedStationId, stations],
  )
  const selectedReader = useMemo(
    () => readers.find((reader) => reader.scanner_station_id === selectedStation?.id),
    [readers, selectedStation],
  )
  const selectedSite = useMemo(
    () => sites.find((site) => site.id === selectedStation?.site_id) || sites[0],
    [sites, selectedStation],
  )
  const selectedWorker = useMemo(
    () => workers.find((worker) => worker.id === selectedWorkerId) || workers[0],
    [selectedWorkerId, workers],
  )
  const activeWorkers = useMemo(() => workers.filter((worker) => worker.status === 'active'), [workers])
  const warnings = useMemo(
    () => events.filter((event) => event.status !== 'accepted' || event.warnings?.length),
    [events],
  )
  const liveHeadcount = useMemo(() => {
    const latestByWorker = new Map<string, ClockEvent>()
    events
      .filter((event) => event.status === 'accepted' || event.status === 'accepted_with_warning')
      .slice()
      .reverse()
      .forEach((event) => {
        if (event.full_name) latestByWorker.set(event.full_name, event)
      })
    return [...latestByWorker.values()].filter((event) => event.event_type === 'clock_in').length
  }, [events])

  async function refresh() {
    setIsLoading(true)
    const bootstrap = await api.get<{
      sites: Site[]
      stations: Station[]
      readers: Reader[]
    }>('/api/bootstrap')
    const workerRows = await api.get<Worker[]>('/api/workers')
    const eventRows = await api.get<ClockEvent[]>('/api/events')
    setSites(bootstrap.sites)
    setStations(bootstrap.stations)
    setReaders(bootstrap.readers)
    setWorkers(workerRows)
    setEvents(eventRows)
    setSelectedStationId((current) => current || bootstrap.stations[0]?.id || '')
    setSelectedWorkerId((current) => current || workerRows[0]?.id || '')
    setIsLoading(false)
  }

  useEffect(() => {
    refresh().catch(console.error)
  }, [])

  useEffect(() => {
    const nextMap: Record<string, string> = {}
    Promise.all(
      workers
        .filter((worker) => worker.token)
        .map(async (worker) => {
          nextMap[worker.id] = await QRCode.toDataURL(worker.token || '', {
            margin: 1,
            width: 164,
            color: { dark: '#111827', light: '#ffffff' },
          })
        }),
    ).then(() => setQrMap(nextMap))
  }, [workers])

  async function createWorker() {
    if (!form.fullName.trim() || !selectedSite) return
    await api.post('/api/workers', {
      fullName: form.fullName.trim(),
      personType: form.personType,
      employeeNumber: form.employeeNumber.trim() || undefined,
      roleName: form.roleName.trim() || undefined,
      email: form.email.trim() || undefined,
      phone: form.phone.trim() || undefined,
      siteId: selectedSite.id,
      validUntil: form.personType === 'employee' ? undefined : form.validUntil ? new Date(form.validUntil).toISOString() : undefined,
    })
    setForm({
      fullName: '',
      personType: form.personType,
      employeeNumber: '',
      roleName: '',
      email: '',
      phone: '',
      validUntil: '',
    })
    await refresh()
  }

  async function scan(payload = scanPayload) {
    if (!selectedStation || !payload.trim()) return
    setIsScanning(true)
    const result = await api.post<ScanResult>('/api/events/scan', {
      scannerStationId: selectedStation.id,
      readerId: selectedReader?.id,
      clientEventUuid: crypto.randomUUID(),
      scannedAt: new Date().toISOString(),
      source: payload.startsWith('QR:') ? 'external_qr' : 'external_nfc',
      payloadType: payload.startsWith('QR:') ? 'wallet_qr' : 'apple_vas',
      payload: payload.replace(/^QR:/, '').trim(),
    })
    setScanResult(result)
    setScanPayload('')
    await refresh()
    setIsScanning(false)
  }

  async function induct(worker: Worker) {
    await api.post(`/api/workers/${worker.id}/induct`, { siteId: worker.site_id || selectedSite?.id })
    await refresh()
  }

  async function addExpiredCert(worker: Worker) {
    await api.post(`/api/workers/${worker.id}/certifications`, {
      certificationType: 'Working at Heights',
      certificateNumber: `WAH-${Math.floor(Math.random() * 9999)}`,
      issuedAt: '2024-01-01',
      expiresAt: '2025-01-01',
    })
    await refresh()
  }

  if (isLoading) {
    return (
      <main className="loading">
        <RefreshCw className="spin" />
        <span>Starting VirtuKey</span>
      </main>
    )
  }

  return (
    <main className="app">
      <section className="phoneStage">
        <div className="phone">
          <div className="statusBar">
            <span>9:41</span>
            <span>LTE 100%</span>
          </div>

          <div className="mobileHeader">
            <div>
              <p className="eyebrow">VirtuKey</p>
              <h1>Virtual Cards</h1>
            </div>
            <button className="roundButton" onClick={() => refresh()} aria-label="Refresh">
              <RefreshCw size={18} />
            </button>
          </div>

          <p className="helperText">Choose a workforce pass to present at site scanners.</p>

          {selectedWorker && (
            <section className={cardClass(selectedWorker.person_type)}>
              <img className="cardLogo" src={virtuKeyLogo} alt="VirtuKey" />
              <div className="cardType">{personLabel(selectedWorker.person_type)}</div>
              <div className="cardIdentity">
                <span>Full Name</span>
                <strong>{selectedWorker.full_name}</strong>
              </div>
              <div className="cardMeta">
                <div>
                  <span>Role</span>
                  <strong>{selectedWorker.role_name || 'Worker'}</strong>
                </div>
                <div>
                  <span>Company and Country</span>
                  <strong>{selectedWorker.organization_name || selectedWorker.site_name || 'Solid Wedge'} · South Africa</strong>
                </div>
              </div>
            </section>
          )}

          <div className="cardRail">
            {workers.map((worker) => (
              <button
                className={worker.id === selectedWorker?.id ? 'railCard active' : 'railCard'}
                key={worker.id}
                onClick={() => setSelectedWorkerId(worker.id)}
              >
                {worker.full_name}
              </button>
            ))}
          </div>

          {selectedWorker && (
            <section className="walletActions">
              <button onClick={() => setScanPayload(selectedWorker.token || '')}>
                <IdCard size={18} />
                Token
              </button>
              <button onClick={() => scan(selectedWorker.token || '')}>
                <HardDrive size={18} />
                Tap
              </button>
              {selectedWorker.induction_status !== 'inducted' && (
                <button onClick={() => induct(selectedWorker)}>
                  <ClipboardCheck size={18} />
                  Induct
                </button>
              )}
            </section>
          )}

          <section className="mobileScanner">
            <div className="sectionTitle">
              <HardDrive size={18} />
              <h2>Scanner Station</h2>
            </div>
            <select value={selectedStation?.id || ''} onChange={(event) => setSelectedStationId(event.target.value)}>
              {stations.map((station) => (
                <option key={station.id} value={station.id}>
                  {station.name}
                </option>
              ))}
            </select>
            <input
              className="scanInput"
              placeholder="Scanner payload, e.g. PASS:..."
              value={scanPayload}
              onChange={(event) => setScanPayload(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') scan()
              }}
            />
            <button className="primary" onClick={() => scan()} disabled={isScanning}>
              <BadgeCheck size={18} />
              Process Scan
            </button>
            {scanResult && (
              <div className={`scanResult ${scanResult.status.includes('rejected') ? 'bad' : scanResult.warnings?.length ? 'warn' : 'good'}`}>
                <strong>{scanResult.worker?.fullName || scanResult.reason || scanResult.status}</strong>
                <span>{scanResult.eventType ? scanResult.eventType.replace('_', ' ') : scanResult.status}</span>
              </div>
            )}
          </section>

          <nav className="bottomNav">
            <span className="active">Cards</span>
            <span>Scanner</span>
            <span>Events</span>
            <span>Profile</span>
          </nav>
        </div>

        <aside className="desktopPanel">
          <section className="metrics">
            <div>
              <Users />
              <span>{activeWorkers.length}</span>
              <p>Active people</p>
            </div>
            <div>
              <LogIn />
              <span>{liveHeadcount}</span>
              <p>On site</p>
            </div>
            <div>
              <ShieldAlert />
              <span>{warnings.length}</span>
              <p>Warnings</p>
            </div>
          </section>

          <section className="panel">
            <div className="sectionTitle">
              <UserPlus size={18} />
              <h2>Issue A Pass</h2>
            </div>
            <div className="formGrid">
              <input placeholder="Full name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
              <select value={form.personType} onChange={(event) => setForm({ ...form, personType: event.target.value })}>
                <option value="employee">Employee</option>
                <option value="subcontractor">Subcontractor</option>
                <option value="visitor">Visitor</option>
              </select>
              <input placeholder="Employee / reference number" value={form.employeeNumber} onChange={(event) => setForm({ ...form, employeeNumber: event.target.value })} />
              <input placeholder="Role" value={form.roleName} onChange={(event) => setForm({ ...form, roleName: event.target.value })} />
              <input placeholder="Email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
              <input placeholder="Phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
              {form.personType !== 'employee' && (
                <label className="dateField">
                  Valid until
                  <input type="datetime-local" value={form.validUntil} onChange={(event) => setForm({ ...form, validUntil: event.target.value })} />
                </label>
              )}
            </div>
            <button className="primary" onClick={createWorker}>
              <IdCard size={18} />
              Issue Wallet Pass
            </button>
          </section>

          <section className="panel">
            <div className="sectionTitle">
              <AlertTriangle size={18} />
              <h2>Pass Tools</h2>
            </div>
            <div className="toolList">
              {workers.slice(0, 4).map((worker) => (
                <button key={worker.id} onClick={() => addExpiredCert(worker)}>
                  Add expired cert for {worker.full_name}
                </button>
              ))}
            </div>
          </section>
        </aside>
      </section>

      <section className="eventsPanel">
        <div className="sectionTitle">
          <LogIn size={18} />
          <h2>Latest Events</h2>
        </div>
        <div className="eventList">
          {events.map((event) => (
            <article className="event" key={event.id}>
              <div className="eventIcon">{event.event_type === 'clock_out' ? <LogOut size={17} /> : <LogIn size={17} />}</div>
              <div>
                <strong>{event.full_name || event.rejection_reason || 'Unknown pass'}</strong>
                <p>
                  {event.event_type.replace('_', ' ')} · {event.source} · {event.status}
                </p>
                <small>{prettyDate(event.recorded_at)}</small>
                {event.warnings?.map((warning) => (
                  <span className="warning" key={warning.code}>
                    {warning.message}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="issuedCards">
        <div className="sectionTitle">
          <IdCard size={18} />
          <h2>Issued QR Fallbacks</h2>
        </div>
        <div className="qrGrid">
          {workers.map((worker) => (
            <article className="qrTile" key={worker.id}>
              <div className="qrBox">{qrMap[worker.id] && <img src={qrMap[worker.id]} alt={`${worker.full_name} pass QR`} />}</div>
              <strong>{worker.full_name}</strong>
              <span>{worker.token}</span>
              <small>{worker.valid_until ? `Valid until ${prettyDate(worker.valid_until)}` : worker.pass_status}</small>
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}

export default App
