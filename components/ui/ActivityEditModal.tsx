'use client'

import { useState, useEffect } from 'react'
import StandardModal from './StandardModal'
import dayjs from 'dayjs'
import 'dayjs/locale/nl'

// Set Dutch locale for dayjs
dayjs.locale('nl')

interface Activity {
  id: string
  reis_id: string
  datum: string
  tijd: string
  naam: string
  omschrijving: string
  opmerkingen?: string
  is_manual?: boolean
}

interface ActivityEditModalProps {
  isOpen: boolean
  onClose: () => void
  activity: Activity | null
  onSave: (updatedActivity: Activity) => void
  onDelete: (activityId: string) => void
  onCreate?: (newActivity: Omit<Activity, 'id'>) => void
  isCreateMode?: boolean
  selectedDate?: string
}

const ACTIVITY_TYPES = [
  { value: 'Transport', label: 'Transport' },
  { value: 'Vlucht', label: 'Vlucht' },
  { value: 'Verblijf', label: 'Verblijf' },
  { value: 'Excursie', label: 'Excursie' },
  { value: 'Actie', label: 'Actie' }
]

export default function ActivityEditModal({
  isOpen,
  onClose,
  activity,
  onSave,
  onDelete,
  onCreate,
  isCreateMode = false,
  selectedDate
}: ActivityEditModalProps) {
  const [formData, setFormData] = useState({
    activiteitstype: 'Transport',
    datum: '',
    starttijd: '',
    titel: '',
    omschrijving: '',
    opmerkingen: ''
  })
  const [isLoading, setIsLoading] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  // Initialize form data when activity changes or create mode
  useEffect(() => {
    if (isCreateMode) {
      setFormData({
        activiteitstype: 'Transport',
        datum: selectedDate || '',
        starttijd: '',
        titel: '',
        omschrijving: '',
        opmerkingen: ''
      })
    } else if (activity) {
      setFormData({
        activiteitstype: 'Transport', // Default value, could be determined from activity data
        datum: activity.datum,
        starttijd: activity.tijd.substring(0, 5), // Extract HH:MM from time
        titel: activity.naam,
        omschrijving: activity.omschrijving,
        opmerkingen: activity.opmerkingen || ''
      })
    }
  }, [activity, isCreateMode, selectedDate])

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  const handleSave = async () => {
    setIsLoading(true)
    try {
      if (isCreateMode && onCreate) {
        const newActivity = {
          reis_id: activity?.reis_id || '', // Will be set by parent component
          datum: formData.datum,
          tijd: formData.starttijd,
          naam: formData.titel,
          omschrijving: formData.omschrijving,
          opmerkingen: formData.opmerkingen || undefined
        }
        await onCreate(newActivity)
      } else if (activity) {
        const updatedActivity: Activity = {
          ...activity,
          datum: formData.datum,
          tijd: formData.starttijd,
          naam: formData.titel,
          omschrijving: formData.omschrijving,
          opmerkingen: formData.opmerkingen || undefined
        }
        await onSave(updatedActivity)
      }
      onClose()
    } catch (error) {
      console.error('Error saving activity:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!activity) return

    setIsDeleting(true)
    try {
      await onDelete(activity.id)
      onClose()
    } catch (error) {
      console.error('Error deleting activity:', error)
    } finally {
      setIsDeleting(false)
    }
  }

  const formatDate = (dateString: string) => {
    return dayjs(dateString).format('dddd DD MMMM YYYY')
  }

  if (!isCreateMode && !activity) return null

  return (
    <StandardModal
      isOpen={isOpen}
      title={isCreateMode ? "Nieuwe activiteit" : "Activiteit bewerken"}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="2xl"
      titleAlign="left"
    >
      {/* Date subtitle */}
      <p className="text-gray-600 text-left mb-6 -mt-6">
        {isCreateMode ? formatDate(selectedDate || '') : formatDate(activity?.datum || '')}
      </p>

      {/* Form */}
      <div className="space-y-6">
        {/* Row 1: Activiteitstype ↔ Titel */}
        <div className="grid grid-cols-2 gap-6 items-center">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Activiteitstype
            </label>
            <select
              value={formData.activiteitstype}
              onChange={(e) => handleInputChange('activiteitstype', e.target.value)}
              className="w-full h-10 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
            >
              {ACTIVITY_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Titel
            </label>
            <input
              type="text"
              value={formData.titel}
              onChange={(e) => handleInputChange('titel', e.target.value)}
              className="w-full h-10 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Row 2: Datum ↔ Starttijd */}
        <div className="grid grid-cols-2 gap-6 items-center">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Datum
            </label>
            <input
              type="date"
              value={formData.datum}
              onChange={(e) => handleInputChange('datum', e.target.value)}
              className="w-full h-10 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Starttijd
            </label>
            <input
              type="time"
              value={formData.starttijd}
              onChange={(e) => handleInputChange('starttijd', e.target.value)}
              className="w-full h-10 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Row 3: Omschrijving ↔ Opmerkingen */}
        <div className="grid grid-cols-2 gap-6 items-start">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Omschrijving
            </label>
            <textarea
              value={formData.omschrijving}
              onChange={(e) => handleInputChange('omschrijving', e.target.value)}
              rows={4}
              className="w-full h-[120px] px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent resize-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Opmerkingen
            </label>
            <textarea
              value={formData.opmerkingen}
              onChange={(e) => handleInputChange('opmerkingen', e.target.value)}
              rows={4}
              placeholder="Extra informatie / opmerkingen voor de pelgrims"
              className="w-full h-[120px] px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent resize-none"
            />
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex justify-between items-center mt-12">
        {/* Delete Button - Only show in edit mode */}
        {!isCreateMode && (
          <button
            onClick={handleDelete}
            disabled={isDeleting}
            className="px-6 py-3 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isDeleting ? 'Verwijderen...' : 'Verwijder'}
          </button>
        )}
        
        {/* Spacer for create mode */}
        {isCreateMode && <div></div>}

        {/* Cancel and Save Buttons */}
        <div className="flex space-x-4">
          <button
            onClick={onClose}
            className="px-6 py-3 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Annuleer
          </button>
          <button
            onClick={handleSave}
            disabled={isLoading || !formData.titel.trim() || !formData.starttijd || !formData.datum}
            className="px-6 py-3 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? 'Opslaan...' : 'Opslaan'}
          </button>
        </div>
      </div>
    </StandardModal>
  )
}
