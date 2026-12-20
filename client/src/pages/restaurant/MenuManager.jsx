import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Clock, ImageOff, Pencil, Plus, Trash2 } from 'lucide-react'
import Modal from '../../components/Modal'
import Spinner from '../../components/Spinner'
import VegMark from '../../components/VegMark'
import FormField from '../../components/FormField'
import ImageUpload from '../../components/ImageUpload'
import { CheckboxField, SelectField, TextAreaField, Toggle } from '../../components/Fields'
import * as svc from '../../services/restaurantService'
import { getErrorMessage, getFieldErrors } from '../../services/api'
import { formatPrice, paiseToRupees, rupeesToPaise } from '../../utils/format'

// Shared "submit with server error handling" helper for the two modals.
function useSubmit(action, onDone) {
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const run = async (e, payload) => {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      await action(payload)
      onDone()
    } catch (err) {
      setErrors(getFieldErrors(err))
      toast.error(getErrorMessage(err, 'Could not save'))
    } finally {
      setSaving(false)
    }
  }
  return { errors, setErrors, saving, run }
}

const Actions = ({ onCancel, saving, label }) => (
  <div className="flex justify-end gap-2 pt-2">
    <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100">Cancel</button>
    <button type="submit" disabled={saving} className="rounded-lg bg-orange-500 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60">{saving ? 'Saving…' : label}</button>
  </div>
)

function CategoryModal({ category, onClose, onSaved }) {
  const [name, setName] = useState(category?.name || '')
  const [description, setDescription] = useState(category?.description || '')
  const { errors, setErrors, saving, run } = useSubmit(
    (p) => (category ? svc.updateCategory(category._id, p) : svc.createCategory(p)),
    () => { toast.success(category ? 'Category updated' : 'Category added'); onSaved() },
  )
  return (
    <Modal title={category ? 'Edit category' : 'Add category'} onClose={onClose}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          if (name.trim().length < 2) { e.preventDefault(); return setErrors({ name: 'Name must be at least 2 characters' }) }
          run(e, { name: name.trim(), description })
        }}
      >
        <FormField label="Category name" id="catName" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} maxLength={60} autoFocus />
        <TextAreaField label="Description (optional)" id="catDesc" value={description} onChange={(e) => setDescription(e.target.value)} error={errors.description} maxLength={300} />
        <Actions onCancel={onClose} saving={saving} label={category ? 'Save changes' : 'Add category'} />
      </form>
    </Modal>
  )
}

function ItemModal({ item, categories, defaultCategoryId, onClose, onSaved }) {
  const [v, setV] = useState({
    name: item?.name || '',
    description: item?.description || '',
    price: item ? paiseToRupees(item.price) : '',
    categoryId: item?.categoryId || defaultCategoryId || categories[0]?._id || '',
    preparationTime: String(item?.preparationTime ?? 15),
    image: item?.image || '',
    isVegetarian: item?.isVegetarian ?? false,
    isAvailable: item?.isAvailable ?? true,
  })
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }))
  const { errors, setErrors, saving, run } = useSubmit(
    (p) => (item ? svc.updateItem(item._id, p) : svc.createItem(p)),
    () => { toast.success(item ? 'Item updated' : 'Item added'); onSaved() },
  )

  return (
    <Modal title={item ? 'Edit food item' : 'Add food item'} onClose={onClose} wide>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          const local = {}
          const paise = rupeesToPaise(v.price)
          if (v.name.trim().length < 2) local.name = 'Name must be at least 2 characters'
          if (paise === null || paise < 1) local.price = 'Enter a price in rupees, e.g. 249 or 249.50'
          if (!/^\d+$/.test(v.preparationTime) || Number(v.preparationTime) < 1) local.preparationTime = 'Whole minutes, at least 1'
          if (!v.categoryId) local.categoryId = 'Choose a category'
          if (Object.keys(local).length) { e.preventDefault(); return setErrors(local) }
          run(e, { name: v.name.trim(), description: v.description, price: paise, categoryId: v.categoryId, preparationTime: Number(v.preparationTime), image: v.image, isVegetarian: v.isVegetarian, isAvailable: v.isAvailable })
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Item name" id="itemName" value={v.name} onChange={set('name')} error={errors.name} maxLength={80} autoFocus />
          <SelectField label="Category" id="itemCat" value={v.categoryId} onChange={set('categoryId')} error={errors.categoryId}>
            {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </SelectField>
          <FormField label="Price (₹)" id="itemPrice" inputMode="decimal" value={v.price} onChange={set('price')} error={errors.price} placeholder="249" />
          <FormField label="Preparation time (minutes)" id="itemPrep" inputMode="numeric" value={v.preparationTime} onChange={set('preparationTime')} error={errors.preparationTime} />
        </div>
        <TextAreaField label="Description" id="itemDesc" value={v.description} onChange={set('description')} error={errors.description} maxLength={500} />
        <ImageUpload label="Food image" value={v.image} onChange={(image) => setV((s) => ({ ...s, image }))} error={errors.image} />
        <div className="flex flex-wrap gap-6">
          <CheckboxField id="itemVeg" label="Vegetarian" checked={v.isVegetarian} onChange={(x) => setV((s) => ({ ...s, isVegetarian: x }))} />
          <CheckboxField id="itemAvail" label="Available for ordering" checked={v.isAvailable} onChange={(x) => setV((s) => ({ ...s, isAvailable: x }))} />
        </div>
        <Actions onCancel={onClose} saving={saving} label={item ? 'Save changes' : 'Add item'} />
      </form>
    </Modal>
  )
}

export default function MenuManager() {
  const [menu, setMenu] = useState(null)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null) // { type: 'category'|'item', category?, item?, defaultCategoryId? }
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(() => svc.getMyMenu().then(setMenu).catch((e) => setError(getErrorMessage(e, 'Could not load menu'))), [])
  useEffect(() => { load() }, [load])

  const closeAndReload = () => { setModal(null); load() }

  const toggleAvailability = async (item, value) => {
    setBusyId(item._id)
    try {
      await svc.setItemAvailability(item._id, value)
      setMenu((m) => m.map((c) => ({ ...c, items: c.items.map((i) => (i._id === item._id ? { ...i, isAvailable: value } : i)) })))
      toast.success(`${item.name} marked ${value ? 'available' : 'unavailable'}`)
    } catch (e) {
      toast.error(getErrorMessage(e))
    } finally {
      setBusyId(null)
    }
  }

  const removeItem = async (item) => {
    if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) return
    try { await svc.deleteItem(item._id); toast.success('Item deleted'); load() } catch (e) { toast.error(getErrorMessage(e)) }
  }
  const removeCategory = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return
    try { await svc.deleteCategory(cat._id); toast.success('Category deleted'); load() } catch (e) { toast.error(getErrorMessage(e)) }
  }

  if (error) return <p className="rounded-lg bg-red-50 p-4 text-red-700">{error}</p>
  if (!menu) return <Spinner />

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Menu</h1>
          <p className="text-slate-600">{menu.length} categories · {menu.reduce((n, c) => n + c.items.length, 0)} items</p>
        </div>
        <button onClick={() => setModal({ type: 'category' })} className="flex items-center gap-1 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600"><Plus size={16} /> Add category</button>
      </div>

      {menu.length === 0 && (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">Create your first category (for example "Starters"), then add food items to it.</div>
      )}

      <div className="mt-6 space-y-6">
        {menu.map((cat) => (
          <section key={cat._id} className="rounded-xl border border-slate-200 bg-white">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div>
                <h2 className="font-semibold">{cat.name} <span className="ml-1 text-sm font-normal text-slate-500">({cat.items.length})</span></h2>
                {cat.description && <p className="text-sm text-slate-500">{cat.description}</p>}
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => setModal({ type: 'item', defaultCategoryId: cat._id })} className="flex items-center gap-1 rounded-lg border border-orange-300 px-3 py-1.5 text-sm font-medium text-orange-700 hover:bg-orange-50"><Plus size={14} /> Add item</button>
                <button onClick={() => setModal({ type: 'category', category: cat })} aria-label={`Edit category ${cat.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={16} /></button>
                <button onClick={() => removeCategory(cat)} aria-label={`Delete category ${cat.name}`} className="rounded-lg p-2 text-red-500 hover:bg-red-50"><Trash2 size={16} /></button>
              </div>
            </header>
            {cat.items.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">No items yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {cat.items.map((item) => (
                  <li key={item._id} className="flex items-center gap-3 p-3">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      {item.image ? <img src={item.image} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-slate-400"><ImageOff size={18} /></div>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2"><VegMark veg={item.isVegetarian} /><span className="truncate font-medium">{item.name}</span></div>
                      <p className="flex items-center gap-3 text-sm text-slate-500"><span className="font-semibold text-slate-800">{formatPrice(item.price)}</span><span className="flex items-center gap-1"><Clock size={12} /> {item.preparationTime} min</span></p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="hidden text-xs text-slate-500 sm:inline">{item.isAvailable ? 'Available' : 'Unavailable'}</span>
                      <Toggle checked={item.isAvailable} disabled={busyId === item._id} onChange={(v) => toggleAvailability(item, v)} label={`${item.name} availability`} />
                      <button onClick={() => setModal({ type: 'item', item })} aria-label={`Edit ${item.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={16} /></button>
                      <button onClick={() => removeItem(item)} aria-label={`Delete ${item.name}`} className="rounded-lg p-2 text-red-500 hover:bg-red-50"><Trash2 size={16} /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {modal?.type === 'category' && <CategoryModal category={modal.category} onClose={() => setModal(null)} onSaved={closeAndReload} />}
      {modal?.type === 'item' && (menu.length === 0
        ? null
        : <ItemModal item={modal.item} categories={menu} defaultCategoryId={modal.defaultCategoryId} onClose={() => setModal(null)} onSaved={closeAndReload} />)}
    </div>
  )
}
