'use client'

import { useState, useEffect, useCallback } from 'react'
import dynamic from 'next/dynamic'
import { summariseWealth } from '@/lib/netWorth'
import BackupNotice from '@/components/BackupNotice'
import { fmtBackupTime, useBackup } from '@/components/useBackup'
import { usePriceBasis } from '@/components/usePriceBasis'

const OverviewTab = dynamic(() => import('@/components/OverviewTab'), { ssr: false })
const AccountsTab = dynamic(() => import('@/components/AccountsTab'), { ssr: false })
const PensionTab = dynamic(() => import('@/components/PensionTab'), { ssr: false })
const PropertyTab = dynamic(() => import('@/components/PropertyTab'), { ssr: false })
const ProjectionTab = dynamic(() => import('@/components/ProjectionTab'), { ssr: false })
const GuideTab = dynamic(() => import('@/components/GuideTab'), { ssr: false })
const UpdateModal = dynamic(() => import('@/components/UpdateModal'), { ssr: false })
const BackupModal = dynamic(() => import('@/components/BackupModal'), { ssr: false })

const TABS = ['Overview', 'Accounts', 'Pension', 'Property', 'Projection', 'Guide']

function fmt(n) {
  return '£' + Math.round(n).toLocaleString('en-GB')
}

export default function Home() {
  const [activeTab, setActiveTab] = useState('Overview')
  const [wealth, setWealth] = useState(null)
  const [history, setHistory] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [showBackups, setShowBackups] = useState(false)
  const { backup, setBackup, refresh: refreshBackup } = useBackup()
  // 'nominal' or 'real' for the whole app, and the price index that 'real' needs
  const { priceBasis, setPriceBasis, inflation } = usePriceBasis()

  const fetchData = useCallback(async () => {
    try {
      const [wealthRes, historyRes] = await Promise.all([
        fetch('/api/wealth'),
        fetch('/api/history'),
      ])
      const [wealthData, historyData] = await Promise.all([
        wealthRes.json(),
        historyRes.json(),
      ])
      setWealth(wealthRes.ok ? wealthData : null)
      setHistory(historyRes.ok ? historyData : null)
    } catch (err) {
      console.error('Failed to load data:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Reload the history with every save: a monthly update adds a point, and earlier months
  // show your share of the home, which depends on the property details.
  const handleSaved = async (updatedWealth) => {
    setWealth(updatedWealth)
    try {
      const res = await fetch('/api/history')
      if (!res.ok) throw new Error('History request failed')
      setHistory(await res.json())
    } catch (err) {
      console.error('Failed to reload history:', err)
    }
  }

  const handleMonthlySaved = (updatedWealth) => {
    setActiveTab('Overview')
    refreshBackup()
    return handleSaved(updatedWealth)
  }

  const lastUpdated = wealth?.lastUpdated
    ? new Date(wealth.lastUpdated).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '—'

  const netWorth = wealth ? summariseWealth(wealth).netWorth : 0

  const backupModal = showBackups && backup && (
    <BackupModal backup={backup} onChange={setBackup} onClose={() => setShowBackups(false)} />
  )

  if (loading) {
    return (
      <div className="min-h-screen bg-bg-dark flex items-center justify-center">
        <div className="text-center">
          <p className="font-playfair text-gold text-3xl mb-2">Patrimony</p>
          <p className="text-text-muted text-sm animate-pulse">Loading your wealth data…</p>
        </div>
      </div>
    )
  }

  if (!wealth || !history) {
    return (
      <div className="min-h-screen bg-bg-dark flex items-center justify-center p-4">
        <div className="text-center max-w-md space-y-2">
          <p className="font-playfair text-gold text-3xl">Patrimony</p>
          <p className="text-text-primary text-sm">
            <code>data/{wealth ? 'history' : 'wealth'}.json</code> is missing or can&apos;t be read.
          </p>
          <p className="text-text-muted text-sm">
            If this is a new installation, copy the <code>.example.json</code> files in the <code>data</code>{' '}
            folder as described in the README, then reload. If you have used Patrimony before, restore
            a backup.
          </p>
          {backup && (
            <button
              onClick={() => setShowBackups(true)}
              className="text-sm text-text-primary border border-white/20 hover:border-gold/60 rounded-lg px-4 py-2"
            >
              Restore a backup
            </button>
          )}
        </div>
        {backupModal}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-bg-dark">
      {/* Navigation */}
      <nav className="border-b border-white/5 bg-bg-dark/80 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <div className="flex-shrink-0">
            <h1 className="font-playfair text-xl text-gold leading-none">Patrimony</h1>
            <p className="text-text-muted text-xs uppercase tracking-widest leading-none mt-0.5">
              Personal Wealth Dashboard
            </p>
          </div>

          {/* Net worth pill (desktop). The Overview shows it in large type already. */}
          {activeTab !== 'Overview' && (
            <div className="hidden md:block text-center">
              <p className="text-text-muted text-xs uppercase tracking-widest leading-none">Net Worth</p>
              <p className="font-playfair text-gold font-bold text-lg leading-tight">{fmt(netWorth)}</p>
            </div>
          )}

          {/* Right side */}
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="hidden sm:block text-right">
              <p className="text-text-muted text-xs uppercase tracking-wide leading-none">
                Last updated
              </p>
              <p className="text-text-primary text-xs mt-0.5">{lastUpdated}</p>
            </div>
            <button
              onClick={() => setShowModal(true)}
              className="bg-gold hover:bg-gold-light text-bg-dark text-sm font-semibold px-4 py-2 rounded-lg transition-colors whitespace-nowrap"
            >
              + Monthly Update
            </button>
          </div>
        </div>
      </nav>

      {/* Tab bar */}
      <div className="border-b border-white/5 bg-bg-dark">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex gap-1 overflow-x-auto py-2">
            {TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={activeTab === tab ? 'tab-btn-active' : 'tab-btn-inactive'}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {backup && (
          <BackupNotice backup={backup} onChange={setBackup} onOpen={() => setShowBackups(true)} />
        )}
        {activeTab === 'Overview' && (
          <OverviewTab
            wealth={wealth}
            history={history}
            onHistoryUpdate={setHistory}
            onWealthUpdate={setWealth}
            priceBasis={priceBasis}
            onPriceBasisChange={setPriceBasis}
            inflation={inflation}
          />
        )}
        {activeTab === 'Accounts' && (
          <AccountsTab wealth={wealth} onWealthUpdate={handleSaved} />
        )}
        {activeTab === 'Pension' && (
          <PensionTab wealth={wealth} onWealthUpdate={setWealth} />
        )}
        {activeTab === 'Property' && (
          <PropertyTab wealth={wealth} onWealthUpdate={handleSaved} />
        )}
        {activeTab === 'Projection' && (
          <ProjectionTab
            wealth={wealth}
            onWealthUpdate={setWealth}
            priceBasis={priceBasis}
            onPriceBasisChange={setPriceBasis}
          />
        )}
        {activeTab === 'Guide' && <GuideTab />}
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <p className="text-text-muted text-xs">
            <span className="font-playfair text-gold">Patrimony</span> — Private &amp; local.{' '}
            {backup?.folder ? 'Copies go only to your backup folder.' : 'Your figures stay on this device.'}
          </p>
          {backup && (
            <button
              onClick={() => setShowBackups(true)}
              className="text-text-muted hover:text-gold text-xs transition-colors"
            >
              {backup.lastSuccess ? `Last backup ${fmtBackupTime(backup.lastSuccess)}` : 'Backups'}
            </button>
          )}
        </div>
      </footer>

      {backupModal}

      {/* Update Modal */}
      {showModal && (
        <UpdateModal
          wealth={wealth}
          onClose={() => setShowModal(false)}
          onSaved={handleMonthlySaved}
        />
      )}
    </div>
  )
}
