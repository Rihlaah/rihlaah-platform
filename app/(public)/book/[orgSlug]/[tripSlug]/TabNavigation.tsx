'use client'

import { useState } from 'react'

type Tab = 'prijzen' | 'reisinformatie' | 'faq'

interface TabNavigationProps {
  activeTab: Tab
  onTabChange: (tab: Tab) => void
}

export default function TabNavigation({ activeTab, onTabChange }: TabNavigationProps) {
  const tabs = [
    { id: 'prijzen' as Tab, label: 'Prijzen en boeken' },
    { id: 'reisinformatie' as Tab, label: 'Reisinformatie' },
    { id: 'faq' as Tab, label: 'Veelgestelde vragen' },
  ]

  return (
    <div className="sticky top-0 z-40 bg-white border-b border-gray-200 shadow-sm">
      <div className="max-w-7xl mx-auto flex items-center gap-8 px-8">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={
              activeTab === tab.id
                ? 'py-6 border-b-[3px] border-black text-black font-bold text-lg'
                : 'py-6 border-b-[3px] border-transparent text-gray-500 font-medium text-lg hover:text-black transition-colors'
            }
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  )
}

