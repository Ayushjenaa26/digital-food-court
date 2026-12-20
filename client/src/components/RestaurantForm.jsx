import { useState } from 'react'
import toast from 'react-hot-toast'
import FormField from './FormField'
import ImageUpload from './ImageUpload'
import { CheckboxField, TextAreaField } from './Fields'
import { getErrorMessage, getFieldErrors } from '../services/api'

// Shared by the restaurant owner (profile) and the admin (create / edit).
//   mode: 'owner' | 'admin-create' | 'admin-edit'
// onSubmit(payload) must throw on failure; the form shows server-side field errors.
export default function RestaurantForm({ initial, mode, onSubmit, onCancel, submitLabel = 'Save' }) {
  const admin = mode !== 'owner'
  const [v, setV] = useState({
    name: initial?.name || '',
    description: initial?.description || '',
    logo: initial?.logo || '',
    coverImage: initial?.coverImage || '',
    location: initial?.location || '',
    cuisines: (initial?.cuisineTypes || []).join(', '),
    open: initial?.openingHours?.open || '09:00',
    close: initial?.openingHours?.close || '22:00',
    isOpen: initial?.isOpen ?? true,
    commissionPercentage: String(initial?.commissionPercentage ?? 10),
    isActive: initial?.isActive ?? true,
    ownerName: '', ownerEmail: '', ownerPhone: '', ownerPassword: '', createOwner: false,
  })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }))
  const setVal = (k) => (val) => setV((s) => ({ ...s, [k]: val }))

  const submit = async (e) => {
    e.preventDefault()
    const local = {}
    if (v.name.trim().length < 2) local.name = 'Name must be at least 2 characters'
    if (admin && (v.commissionPercentage === '' || Number.isNaN(Number(v.commissionPercentage)) || v.commissionPercentage < 0 || v.commissionPercentage > 100)) local.commissionPercentage = 'Enter a value between 0 and 100'
    if (Object.keys(local).length) return setErrors(local)

    const payload = {
      name: v.name.trim(),
      description: v.description,
      logo: v.logo,
      coverImage: v.coverImage,
      location: v.location,
      cuisineTypes: v.cuisines.split(',').map((c) => c.trim()).filter(Boolean),
      openingHours: { open: v.open, close: v.close },
      isOpen: v.isOpen,
    }
    if (admin) {
      payload.commissionPercentage = Number(v.commissionPercentage)
      payload.isActive = v.isActive
    }
    if (mode === 'admin-create' && v.createOwner) {
      payload.owner = { name: v.ownerName, email: v.ownerEmail, phone: v.ownerPhone, password: v.ownerPassword }
    }

    setSaving(true)
    setErrors({})
    try {
      await onSubmit(payload)
    } catch (err) {
      setErrors(getFieldErrors(err))
      toast.error(getErrorMessage(err, 'Could not save'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <FormField label="Restaurant name" id="name" value={v.name} onChange={set('name')} error={errors.name} maxLength={80} required />
      <TextAreaField label="Description" id="description" value={v.description} onChange={set('description')} error={errors.description} maxLength={1000} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Location in the food court" id="location" value={v.location} onChange={set('location')} error={errors.location} placeholder="Counter 3, Level 1" />
        <FormField label="Cuisine types (comma separated)" id="cuisines" value={v.cuisines} onChange={set('cuisines')} error={errors.cuisineTypes} placeholder="Italian, Pizza" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Opens at" id="open" type="time" value={v.open} onChange={set('open')} error={errors.openingHours} />
        <FormField label="Closes at" id="close" type="time" value={v.close} onChange={set('close')} />
      </div>
      <p className="-mt-2 text-xs text-slate-500">Use the same time for both to stay open 24 hours. Overnight ranges (e.g. 18:00 – 02:00) work too.</p>
      <ImageUpload label="Logo" value={v.logo} onChange={setVal('logo')} error={errors.logo} rounded />
      <ImageUpload label="Cover image" value={v.coverImage} onChange={setVal('coverImage')} error={errors.coverImage} />
      <div className="flex flex-wrap gap-6">
        <CheckboxField id="isOpen" label="Accepting orders (open switch)" checked={v.isOpen} onChange={setVal('isOpen')} />
        {admin && <CheckboxField id="isActive" label="Active (visible to customers)" checked={v.isActive} onChange={setVal('isActive')} />}
      </div>

      {admin && (
        <FormField label="Commission (%)" id="commissionPercentage" type="number" min="0" max="100" step="0.1" value={v.commissionPercentage} onChange={set('commissionPercentage')} error={errors.commissionPercentage} />
      )}

      {mode === 'admin-create' && (
        <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold text-slate-700">Owner login</legend>
          <CheckboxField id="createOwner" label="Create a login for the restaurant owner" checked={v.createOwner} onChange={setVal('createOwner')} />
          {v.createOwner && (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Owner name" id="ownerName" value={v.ownerName} onChange={set('ownerName')} error={errors['owner.name']} />
              <FormField label="Owner email" id="ownerEmail" type="email" value={v.ownerEmail} onChange={set('ownerEmail')} error={errors['owner.email']} />
              <FormField label="Owner phone" id="ownerPhone" value={v.ownerPhone} onChange={set('ownerPhone')} error={errors['owner.phone']} />
              <FormField label="Temporary password" id="ownerPassword" type="password" autoComplete="new-password" value={v.ownerPassword} onChange={set('ownerPassword')} error={errors['owner.password']} />
            </div>
          )}
        </fieldset>
      )}

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100">Cancel</button>}
        <button type="submit" disabled={saving} className="rounded-lg bg-orange-500 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60">{saving ? 'Saving…' : submitLabel}</button>
      </div>
    </form>
  )
}
