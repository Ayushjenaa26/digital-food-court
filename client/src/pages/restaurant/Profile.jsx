import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import RestaurantForm from '../../components/RestaurantForm'
import Spinner from '../../components/Spinner'
import { getMyRestaurant, updateMyRestaurant } from '../../services/restaurantService'
import { getErrorMessage } from '../../services/api'

export default function Profile() {
  const [restaurant, setRestaurant] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getMyRestaurant().then(setRestaurant).catch((e) => setError(getErrorMessage(e, 'Could not load profile')))
  }, [])

  if (error) return <p className="rounded-lg bg-red-50 p-4 text-red-700">{error}</p>
  if (!restaurant) return <Spinner />

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Restaurant profile</h1>
      <p className="mb-5 text-slate-600">This is what customers see. Commission and visibility are managed by the food court admin.</p>
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <RestaurantForm
          key={restaurant.updatedAt}
          mode="owner"
          initial={restaurant}
          submitLabel="Save changes"
          onSubmit={async (payload) => {
            setRestaurant(await updateMyRestaurant(payload))
            toast.success('Profile updated')
          }}
        />
      </div>
    </div>
  )
}
