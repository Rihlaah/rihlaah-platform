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
  activity_type?: string
  deadline_tijd?: string | null
  verzend_notificatie?: boolean
  toon_in_schema?: boolean
  type_reactie?: string | null
  doelgroep?: string | null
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
  { value: 'Actie', label: 'Actie' },
  { value: 'Vlucht', label: 'Vlucht' },
  { value: 'Verblijf', label: 'Verblijf' },
  { value: 'Transport', label: 'Transport' },
  { value: 'Excursie', label: 'Excursie' }
]

const REACTIE_TYPES = [
  { value: 'no_response', label: 'Geen reactie vereist' },
  { value: 'mark_done', label: 'Markeren als gedaan' },
  { value: 'photo_upload', label: 'Foto uploaden' }
]

const DOELGROEP_OPTIONS = [
  { value: 'all', label: 'Alle pelgrims' },
  { value: 'group_1', label: 'Groep 1' },
  { value: 'group_2', label: 'Groep 2' },
  { value: 'men', label: 'Mannen' },
  { value: 'women', label: 'Vrouwen' }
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
    activiteitstype: 'Actie',
    datum: '',
    starttijd: '',
    titel: '',
    omschrijving: '',
    opmerkingen: '',
    deadline: '',
    verzendNotificatie: false,
    toonInSchema: true,
    typeReactie: 'no_response',
    doelgroep: 'all'
  })
  const [isLoading, setIsLoading] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  // Initialize form data when activity changes or create mode
  useEffect(() => {
    if (isCreateMode) {
      setFormData({
        activiteitstype: 'Actie',
        datum: selectedDate || '',
        starttijd: '',
        titel: '',
        omschrijving: '',
        opmerkingen: '',
        deadline: '',
        verzendNotificatie: false,
        toonInSchema: true,
        typeReactie: 'no_response',
        doelgroep: 'all'
      })
    } else if (activity) {
      setFormData({
        activiteitstype: activity.activity_type || 'Actie',
        datum: activity.datum,
        starttijd: activity.tijd.substring(0, 5), // Extract HH:MM from time
        titel: activity.naam,
        omschrijving: activity.omschrijving,
        opmerkingen: activity.opmerkingen || '',
        deadline: activity.deadline_tijd || '',
        verzendNotificatie: activity.verzend_notificatie || false,
        toonInSchema: activity.toon_in_schema !== false,
        typeReactie: activity.type_reactie || 'no_response',
        doelgroep: activity.doelgroep || 'all'
      })
    }
  }, [activity, isCreateMode, selectedDate])

  const handleInputChange = (field: string, value: string | boolean) => {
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
          opmerkingen: formData.opmerkingen || undefined,
          activity_type: formData.activiteitstype,
          deadline_tijd: formData.deadline || null,
          verzend_notificatie: formData.verzendNotificatie,
          toon_in_schema: formData.toonInSchema,
          type_reactie: formData.typeReactie,
          doelgroep: formData.doelgroep,
          is_manual: true // Handmatig toegevoegde activiteiten moeten beschermd worden
        }
        console.log('ActivityEditModal - Sending to parent (CREATE):', newActivity)
        await onCreate(newActivity)
      } else if (activity) {
        const updatedActivity: Activity = {
          ...activity,
          datum: formData.datum,
          tijd: formData.starttijd,
          naam: formData.titel,
          omschrijving: formData.omschrijving,
          opmerkingen: formData.opmerkingen || undefined,
          activity_type: formData.activiteitstype,
          deadline_tijd: formData.deadline || null,
          verzend_notificatie: formData.verzendNotificatie,
          toon_in_schema: formData.toonInSchema,
          type_reactie: formData.typeReactie,
          doelgroep: formData.doelgroep,
          // Behoud de bestaande is_manual waarde (true voor handmatig toegevoegd, false voor systeem)
          is_manual: activity.is_manual !== undefined ? activity.is_manual : true
        }
        console.log('ActivityEditModal - Sending to parent (UPDATE):', updatedActivity)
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
        {/* Row 1: Categorie ↔ Titel */}
        <div className="grid grid-cols-2 gap-6 items-center">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Categorie
            </label>
            <select
              value={formData.activiteitstype}
              onChange={(e) => handleInputChange('activiteitstype', e.target.value)}
              className="w-full h-10 px-3 py-2 border border-yellow-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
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
              className="w-full h-10 px-3 py-2 border border-yellow-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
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
              className="w-full h-10 px-3 py-2 border border-yellow-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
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
              className="w-full h-10 px-3 py-2 border border-yellow-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Row 3: Deadline */}
        <div className="grid grid-cols-2 gap-6 items-center">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Deadline (optioneel)
            </label>
            <input
              type="time"
              value={formData.deadline}
              onChange={(e) => handleInputChange('deadline', e.target.value)}
              className="w-full h-10 px-3 py-2 border border-yellow-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
            />
          </div>
          <div></div>
        </div>

        {/* Row 4: Verzendmethode */}
        <div className="grid grid-cols-2 gap-6 items-center">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Verzendmethode
            </label>
            <div className="space-y-2">
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={formData.verzendNotificatie}
                  onChange={(e) => handleInputChange('verzendNotificatie', e.target.checked)}
                  className="w-4 h-4 text-yellow-500 border-yellow-500 rounded focus:ring-yellow-500 focus:ring-2"
                />
                <span className="ml-2 text-sm text-gray-700">Stuur notificatie</span>
              </label>
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={formData.toonInSchema}
                  onChange={(e) => handleInputChange('toonInSchema', e.target.checked)}
                  className="w-4 h-4 text-yellow-500 border-yellow-500 rounded focus:ring-yellow-500 focus:ring-2"
                />
                <span className="ml-2 text-sm text-gray-700">Toon in reisschema</span>
              </label>
            </div>
          </div>
          <div></div>
        </div>

        {/* Row 5: Type Reactie ↔ Doelgroep */}
        <div className="grid grid-cols-2 gap-6 items-center">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Type Reactie
            </label>
            <select
              value={formData.typeReactie}
              onChange={(e) => handleInputChange('typeReactie', e.target.value)}
              className="w-full h-10 px-3 py-2 border border-yellow-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
            >
              {REACTIE_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Doelgroep
            </label>
            <select
              value={formData.doelgroep}
              onChange={(e) => handleInputChange('doelgroep', e.target.value)}
              className="w-full h-10 px-3 py-2 border border-yellow-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
            >
              {DOELGROEP_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 6: Omschrijving ↔ Opmerkingen */}
        <div className="grid grid-cols-2 gap-6 items-start">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Omschrijving
            </label>
            <textarea
              value={formData.omschrijving}
              onChange={(e) => handleInputChange('omschrijving', e.target.value)}
              rows={4}
              className="w-full h-[120px] px-3 py-2 border border-yellow-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent resize-none"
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
              className="w-full h-[120px] px-3 py-2 border border-yellow-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent resize-none"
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
