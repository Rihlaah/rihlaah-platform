'use client'

import { useState } from 'react'

interface ImportResult {
  success: Array<{ row: number; name: string; email: string }>
  errors: Array<{ row: number; name: string; error: string }>
}

interface PilgrimImportModalProps {
  isOpen: boolean
  onClose: () => void
  tripId: string
  organisatieId: string
  onImportComplete: () => void
}

export default function PilgrimImportModal({ 
  isOpen, 
  onClose, 
  tripId, 
  organisatieId,
  onImportComplete 
}: PilgrimImportModalProps) {
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0])
      setResult(null)
      setError(null)
    }
  }

  const handleImport = async () => {
    if (!file) {
      setError('Selecteer eerst een bestand')
      return
    }

    try {
      setUploading(true)
      setError(null)
      setResult(null)

      const formData = new FormData()
      formData.append('file', file)
      formData.append('tripId', tripId)
      formData.append('organisatieId', organisatieId)

      console.log('🚀 Uploading file:', { fileName: file.name, tripId, organisatieId })

      const response = await fetch('/api/import/pilgrims', {
        method: 'POST',
        body: formData
      })

      const data = await response.json()
      console.log('📥 Import response:', data)

      if (!response.ok) {
        throw new Error(data.error || 'Import mislukt')
      }

      setResult(data.results)
      
      // If all successful, close modal after 2 seconds
      if (data.results.errors.length === 0) {
        setTimeout(() => {
          onImportComplete()
          onClose()
        }, 2000)
      }

    } catch (err) {
      console.error('Import error:', err)
      setError(err instanceof Error ? err.message : 'Er is een fout opgetreden')
    } finally {
      setUploading(false)
    }
  }

  const handleClose = () => {
    setFile(null)
    setResult(null)
    setError(null)
    onClose()
  }

  const downloadTemplate = async () => {
    try {
      const response = await fetch('/api/import/pilgrims')
      if (!response.ok) {
        throw new Error('Kon template niet downloaden')
      }
      
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'pelgrims-import-template.xlsx'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Error downloading template:', error)
      alert('Er is een fout opgetreden bij het downloaden van het template')
    }
  }

  return (
    <div 
      className="fixed inset-0 flex items-center justify-center z-50" 
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.2)' }}
      onClick={handleClose}
    >
      <div 
        className="bg-white rounded-2xl shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto relative p-12"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button (X) */}
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors z-10"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
        
        {/* Title */}
        <h3 className="text-2xl font-semibold text-yellow-500 text-center mb-8">
          Pelgrims importeren
        </h3>

        {/* Content */}
        <div className="space-y-6">
          {/* Instructions */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="font-semibold text-blue-900 mb-2">📋 Instructies</h3>
            <ol className="list-decimal list-inside space-y-1 text-sm text-blue-800">
              <li>Download het Excel template bestand</li>
              <li>Vul de pelgrimgegevens in (1 pelgrim per rij)</li>
              <li>Sla het bestand op als .xlsx</li>
              <li>Upload het bestand hieronder</li>
            </ol>
          </div>

          {/* Download Template Button */}
          <div>
            <button
              onClick={downloadTemplate}
              className="w-full bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium py-3 px-4 rounded-lg border-2 border-gray-300 transition-colors flex items-center justify-center"
            >
              <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Download Excel Template
            </button>
          </div>

          {/* File Upload */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Upload Excel bestand (.xlsx)
            </label>
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="block w-full text-sm text-gray-500
                file:mr-4 file:py-2 file:px-4
                file:rounded-lg file:border-0
                file:text-sm file:font-semibold
                file:bg-yellow-400 file:text-white
                hover:file:bg-yellow-500
                file:cursor-pointer cursor-pointer"
            />
            {file && (
              <p className="mt-2 text-sm text-gray-600">
                ✅ Geselecteerd: {file.name}
              </p>
            )}
          </div>

          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-red-800 font-medium">❌ {error}</p>
            </div>
          )}

          {/* Results */}
          {result && (
            <div className="space-y-4">
              {/* Success */}
              {result.success.length > 0 && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <h3 className="font-semibold text-green-900 mb-2">
                    ✅ Succesvol geïmporteerd ({result.success.length})
                  </h3>
                  <div className="max-h-40 overflow-y-auto">
                    <ul className="text-sm text-green-800 space-y-1">
                      {result.success.map((item, idx) => (
                        <li key={idx}>
                          Rij {item.row}: {item.name} ({item.email})
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* Errors */}
              {result.errors.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <h3 className="font-semibold text-red-900 mb-2">
                    ❌ Fouten ({result.errors.length})
                  </h3>
                  <div className="max-h-40 overflow-y-auto">
                    <ul className="text-sm text-red-800 space-y-1">
                      {result.errors.map((item, idx) => (
                        <li key={idx}>
                          Rij {item.row}: {item.name} - {item.error}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {!result && (
          <div className="flex justify-end mt-8">
            <button
              onClick={handleImport}
              disabled={!file || uploading}
              className="px-8 py-3 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors min-w-[140px]"
            >
              {uploading ? 'Bezig met importeren...' : 'Importeren'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

