import { StatusBar } from 'expo-status-bar'
import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  ImageStyle,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'

const logo = require('./assets/VKT-logo.png')
declare const process: { env?: { EXPO_PUBLIC_API_URL?: string } }
const API_URL = process.env?.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api'

type AppMode = 'contractor' | 'admin'

type Worker = {
  id: string
  full_name: string
  person_type: 'employee' | 'subcontractor' | 'visitor'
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
  status: string
  eventType?: string
  reason?: string
  worker?: { fullName: string }
  warnings?: Array<{ code: string; message: string }>
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`)
  if (!response.ok) throw new Error(await response.text())
  return response.json()
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error(await response.text())
  return response.json()
}

function personLabel(type?: string) {
  if (type === 'subcontractor') return 'Subcontractor'
  if (type === 'visitor') return 'Visitor'
  return 'Employee'
}

function formatTime(value?: string) {
  if (!value) return 'No activity'
  return new Intl.DateTimeFormat('en-ZA', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

export default function App() {
  const [mode, setMode] = useState<AppMode>('contractor')
  const [workers, setWorkers] = useState<Worker[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [readers, setReaders] = useState<Reader[]>([])
  const [events, setEvents] = useState<ClockEvent[]>([])
  const [selectedWorkerId, setSelectedWorkerId] = useState('')
  const [selectedStationId, setSelectedStationId] = useState('')
  const [isExpanded, setIsExpanded] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isScanning, setIsScanning] = useState(false)
  const [scanResult, setScanResult] = useState<ScanResult | null>(null)
  const [search, setSearch] = useState('')

  const selectedWorker = useMemo(
    () => workers.find((worker) => worker.id === selectedWorkerId) || workers[0],
    [selectedWorkerId, workers],
  )
  const selectedStation = useMemo(
    () => stations.find((station) => station.id === selectedStationId) || stations[0],
    [selectedStationId, stations],
  )
  const selectedReader = useMemo(
    () => readers.find((reader) => reader.scanner_station_id === selectedStation?.id),
    [readers, selectedStation],
  )
  const filteredWorkers = useMemo(
    () => workers.filter((worker) => worker.full_name.toLowerCase().includes(search.toLowerCase())),
    [search, workers],
  )
  const warningEvents = useMemo(
    () => events.filter((event) => event.status !== 'accepted' || event.warnings.length > 0),
    [events],
  )
  const liveHeadcount = useMemo(() => {
    const latest = new Map<string, ClockEvent>()
    events
      .filter((event) => event.status === 'accepted' || event.status === 'accepted_with_warning')
      .slice()
      .reverse()
      .forEach((event) => {
        if (event.full_name) latest.set(event.full_name, event)
      })
    return [...latest.values()].filter((event) => event.event_type === 'clock_in').length
  }, [events])

  async function refresh() {
    const bootstrap = await getJson<{ stations: Station[]; readers: Reader[] }>('/bootstrap')
    const workerRows = await getJson<Worker[]>('/workers')
    const eventRows = await getJson<ClockEvent[]>('/events')
    setStations(bootstrap.stations)
    setReaders(bootstrap.readers)
    setWorkers(workerRows)
    setEvents(eventRows)
    setSelectedWorkerId((current) => current || workerRows[0]?.id || '')
    setSelectedStationId((current) => current || bootstrap.stations[0]?.id || '')
  }

  useEffect(() => {
    refresh()
      .catch((error) => {
        console.warn(error)
      })
      .finally(() => setIsLoading(false))
  }, [])

  async function tapCard() {
    if (!selectedWorker?.token || !selectedStation) return
    setIsScanning(true)
    try {
      const result = await postJson<ScanResult>('/events/scan', {
        scannerStationId: selectedStation.id,
        readerId: selectedReader?.id,
        clientEventUuid: `${Date.now()}-${Math.random()}`,
        scannedAt: new Date().toISOString(),
        source: 'phone_nfc_fallback',
        payloadType: 'wallet_nfc',
        payload: selectedWorker.token,
      })
      setScanResult(result)
      await refresh()
    } finally {
      setIsScanning(false)
    }
  }

  if (isLoading) {
    return (
      <SafeAreaView style={styles.loading}>
        <ActivityIndicator color="#d8dde5" />
        <Text style={styles.loadingText}>Loading VirtuKey</Text>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <Text style={styles.kicker}>VirtuKey</Text>
            <Text style={styles.title}>{mode === 'admin' ? 'Command Center' : 'Virtual Card'}</Text>
          </View>
          <Pressable style={styles.refreshButton} onPress={refresh}>
            <Text style={styles.refreshText}>Refresh</Text>
          </Pressable>
        </View>

        <View style={styles.modeSwitch}>
          <Pressable style={[styles.modeButton, mode === 'contractor' && styles.modeButtonActive]} onPress={() => setMode('contractor')}>
            <Text style={[styles.modeText, mode === 'contractor' && styles.modeTextActive]}>Contractor</Text>
          </Pressable>
          <Pressable style={[styles.modeButton, mode === 'admin' && styles.modeButtonActive]} onPress={() => setMode('admin')}>
            <Text style={[styles.modeText, mode === 'admin' && styles.modeTextActive]}>Admin</Text>
          </Pressable>
        </View>

        {mode === 'contractor' && selectedWorker ? (
          <>
            <Pressable style={[styles.card, isScanning && styles.cardScanning]} onPress={tapCard}>
              <View style={styles.cardTopLine} />
              <View style={styles.cardHeader}>
                <Text style={styles.cardType}>{personLabel(selectedWorker.person_type)}</Text>
                <Image source={logo} style={styles.logo as ImageStyle} resizeMode="contain" />
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.cardLabel}>Full Name</Text>
                <Text style={styles.cardName}>{selectedWorker.full_name}</Text>
              </View>
              <View style={styles.cardFooter}>
                <View style={styles.cardColumn}>
                  <Text style={styles.cardLabel}>Role</Text>
                  <Text style={styles.cardValue}>{selectedWorker.role_name || 'Worker'}</Text>
                </View>
                <View style={styles.cardColumn}>
                  <Text style={styles.cardLabel}>Company and Country</Text>
                  <Text style={styles.cardValue}>{selectedWorker.organization_name || selectedWorker.site_name || 'Solid Wedge'} · South Africa</Text>
                </View>
              </View>
              <Text style={styles.tapHint}>{isScanning ? 'Presenting card...' : 'Press card to tap'}</Text>
            </Pressable>

            <Pressable style={styles.expandButton} onPress={() => setIsExpanded((value) => !value)}>
              <Text style={styles.expandText}>{isExpanded ? 'Hide expanded card' : 'Expand card'}</Text>
            </Pressable>

            {isExpanded && (
              <View style={styles.expandedPanel}>
                <InfoRow label="Pass Status" value={selectedWorker.pass_status || 'active'} />
                <InfoRow label="Induction" value={selectedWorker.induction_status.replace('_', ' ')} />
                <InfoRow label="Token" value={selectedWorker.token || 'Pending'} mono />
                <InfoRow label="Valid Until" value={selectedWorker.valid_until ? formatTime(selectedWorker.valid_until) : 'No expiry'} />
              </View>
            )}

            {scanResult && (
              <View style={[styles.resultPanel, scanResult.status.includes('rejected') ? styles.resultBad : styles.resultGood]}>
                <Text style={styles.resultTitle}>{scanResult.worker?.fullName || scanResult.reason || scanResult.status}</Text>
                <Text style={styles.resultText}>{scanResult.eventType || scanResult.status}</Text>
                {scanResult.warnings?.map((warning) => (
                  <Text key={warning.code} style={styles.warningText}>{warning.message}</Text>
                ))}
              </View>
            )}

            <View style={styles.workerRail}>
              {workers.map((worker) => (
                <Pressable
                  key={worker.id}
                  style={[styles.workerChip, worker.id === selectedWorker.id && styles.workerChipActive]}
                  onPress={() => setSelectedWorkerId(worker.id)}
                >
                  <Text style={[styles.workerChipText, worker.id === selectedWorker.id && styles.workerChipTextActive]}>{worker.full_name}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <AdminView
            workers={filteredWorkers}
            events={events}
            warnings={warningEvents.length}
            headcount={liveHeadcount}
            search={search}
            setSearch={setSearch}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, mono && styles.mono]}>{value}</Text>
    </View>
  )
}

function AdminView({
  workers,
  events,
  warnings,
  headcount,
  search,
  setSearch,
}: {
  workers: Worker[]
  events: ClockEvent[]
  warnings: number
  headcount: number
  search: string
  setSearch: (value: string) => void
}) {
  return (
    <View style={styles.admin}>
      <View style={styles.metricGrid}>
        <Metric label="People" value={String(workers.length)} />
        <Metric label="On Site" value={String(headcount)} />
        <Metric label="Warnings" value={String(warnings)} />
      </View>

      <TextInput
        style={styles.search}
        placeholder="Search workers"
        placeholderTextColor="#858b96"
        value={search}
        onChangeText={setSearch}
      />

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>All Workers</Text>
        {workers.map((worker) => (
          <View key={worker.id} style={styles.workerRow}>
            <View>
              <Text style={styles.workerName}>{worker.full_name}</Text>
              <Text style={styles.workerMeta}>{personLabel(worker.person_type)} · {worker.role_name || 'No role'}</Text>
            </View>
            <Text style={styles.statusPill}>{worker.induction_status === 'inducted' ? 'Ready' : 'Induct'}</Text>
          </View>
        ))}
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>All Activity</Text>
        {events.map((event) => (
          <View key={event.id} style={styles.activityRow}>
            <View style={styles.activityDot} />
            <View style={styles.activityBody}>
              <Text style={styles.activityTitle}>{event.full_name || event.rejection_reason || 'Unknown pass'}</Text>
              <Text style={styles.activityMeta}>{event.event_type.replace('_', ' ')} · {event.source} · {event.status}</Text>
              <Text style={styles.activityTime}>{formatTime(event.recorded_at)}</Text>
              {event.warnings.map((warning) => (
                <Text key={warning.code} style={styles.warningText}>{warning.message}</Text>
              ))}
            </View>
          </View>
        ))}
      </View>
    </View>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#07090d',
  },
  content: {
    padding: 18,
    paddingBottom: 36,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#07090d',
  },
  loadingText: {
    marginTop: 10,
    color: '#d8dde5',
    fontWeight: '800',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  kicker: {
    color: '#aab2bf',
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  title: {
    color: '#f6f7f9',
    fontSize: 30,
    fontWeight: '900',
  },
  refreshButton: {
    paddingHorizontal: 14,
    height: 40,
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#151a22',
  },
  refreshText: {
    color: '#d8dde5',
    fontWeight: '800',
  },
  modeSwitch: {
    flexDirection: 'row',
    padding: 4,
    marginBottom: 18,
    borderRadius: 10,
    backgroundColor: '#11161e',
  },
  modeButton: {
    flex: 1,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 7,
  },
  modeButtonActive: {
    backgroundColor: '#d8dde5',
  },
  modeText: {
    color: '#98a2b3',
    fontWeight: '800',
  },
  modeTextActive: {
    color: '#07090d',
  },
  card: {
    minHeight: 292,
    padding: 22,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#5e6671',
    backgroundColor: '#12161d',
    shadowColor: '#d8dde5',
    shadowOpacity: 0.18,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8,
    overflow: 'hidden',
  },
  cardScanning: {
    borderColor: '#f6f7f9',
  },
  cardTopLine: {
    position: 'absolute',
    top: 0,
    left: 22,
    right: 22,
    height: 3,
    backgroundColor: '#d8dde5',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  cardType: {
    color: '#101318',
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    backgroundColor: '#d8dde5',
    fontSize: 12,
    fontWeight: '900',
  },
  logo: {
    width: 82,
    height: 38,
  },
  cardBody: {
    marginTop: 54,
  },
  cardLabel: {
    color: '#9ca3af',
    fontSize: 12,
    fontWeight: '800',
  },
  cardName: {
    marginTop: 4,
    color: '#f6f7f9',
    fontSize: 30,
    lineHeight: 32,
    fontWeight: '900',
  },
  cardFooter: {
    gap: 16,
    marginTop: 28,
  },
  cardColumn: {
    gap: 4,
  },
  cardValue: {
    color: '#f6f7f9',
    fontSize: 15,
    fontWeight: '800',
  },
  tapHint: {
    marginTop: 22,
    color: '#d8dde5',
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  expandButton: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    borderRadius: 10,
    backgroundColor: '#d8dde5',
  },
  expandText: {
    color: '#07090d',
    fontWeight: '900',
  },
  expandedPanel: {
    gap: 10,
    marginTop: 12,
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#11161e',
  },
  infoRow: {
    gap: 3,
  },
  infoLabel: {
    color: '#858b96',
    fontSize: 12,
    fontWeight: '800',
  },
  infoValue: {
    color: '#f6f7f9',
    fontWeight: '800',
  },
  mono: {
    fontFamily: 'monospace',
    fontSize: 12,
  },
  resultPanel: {
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
  },
  resultGood: {
    backgroundColor: '#123526',
  },
  resultBad: {
    backgroundColor: '#3c1714',
  },
  resultTitle: {
    color: '#f6f7f9',
    fontWeight: '900',
  },
  resultText: {
    marginTop: 3,
    color: '#d8dde5',
  },
  warningText: {
    marginTop: 5,
    color: '#ffca6a',
    fontSize: 12,
    fontWeight: '700',
  },
  workerRail: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
    flexWrap: 'wrap',
  },
  workerChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#11161e',
  },
  workerChipActive: {
    backgroundColor: '#d8dde5',
  },
  workerChipText: {
    color: '#d8dde5',
    fontWeight: '800',
  },
  workerChipTextActive: {
    color: '#07090d',
  },
  admin: {
    gap: 14,
  },
  metricGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  metric: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#11161e',
  },
  metricValue: {
    color: '#f6f7f9',
    fontSize: 28,
    fontWeight: '900',
  },
  metricLabel: {
    color: '#98a2b3',
    fontSize: 12,
    fontWeight: '800',
  },
  search: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 10,
    color: '#f6f7f9',
    backgroundColor: '#11161e',
  },
  panel: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#11161e',
  },
  panelTitle: {
    marginBottom: 10,
    color: '#f6f7f9',
    fontSize: 18,
    fontWeight: '900',
  },
  workerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#242a35',
  },
  workerName: {
    color: '#f6f7f9',
    fontWeight: '900',
  },
  workerMeta: {
    marginTop: 3,
    color: '#98a2b3',
    fontSize: 12,
    fontWeight: '700',
  },
  statusPill: {
    alignSelf: 'center',
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    color: '#07090d',
    backgroundColor: '#d8dde5',
    fontSize: 12,
    fontWeight: '900',
  },
  activityRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#242a35',
  },
  activityDot: {
    width: 9,
    height: 9,
    marginTop: 5,
    borderRadius: 5,
    backgroundColor: '#d8dde5',
  },
  activityBody: {
    flex: 1,
  },
  activityTitle: {
    color: '#f6f7f9',
    fontWeight: '900',
  },
  activityMeta: {
    marginTop: 2,
    color: '#98a2b3',
    fontSize: 12,
    fontWeight: '700',
  },
  activityTime: {
    marginTop: 3,
    color: '#858b96',
    fontSize: 12,
  },
})
