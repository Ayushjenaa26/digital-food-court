import { Navigate, Route, Routes } from 'react-router-dom'
import Orders from './pages/restaurant/Orders'
import OrderHistory from './pages/restaurant/OrderHistory'
import CartPage from './pages/customer/CartPage'
import Checkout from './pages/customer/Checkout'
import PaymentResult from './pages/customer/PaymentResult'
import OrderConfirmation from './pages/customer/OrderConfirmation'
import OrderTracking from './pages/customer/OrderTracking'
import ProtectedRoute from './components/ProtectedRoute'
import GuestRoute from './components/GuestRoute'
import PublicLayout from './layouts/PublicLayout'
import CustomerLayout from './layouts/CustomerLayout'
import RestaurantLayout from './layouts/RestaurantLayout'
import AdminLayout from './layouts/AdminLayout'
import Landing from './pages/Landing'
import Login from './pages/Login'
import Register from './pages/Register'
import RestaurantList from './pages/restaurants/RestaurantList'
import RestaurantDetail from './pages/restaurants/RestaurantDetail'
import Overview from './pages/restaurant/Overview'
import MenuManager from './pages/restaurant/MenuManager'
import Profile from './pages/restaurant/Profile'
import AdminRestaurants from './pages/admin/AdminRestaurants'
import Dashboard from './pages/admin/Dashboard'
import RestaurantPerformance from './pages/admin/RestaurantPerformance'
import Revenue from './pages/admin/Revenue'
import Settlements from './pages/admin/Settlements'
import Reports from './pages/admin/Reports'
import NotFound from './pages/NotFound'
import NotificationsPage from './pages/NotificationsPage'
import DashboardLayout from './layouts/DashboardLayout'
import { ROLES } from './utils/roles'

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/restaurants" element={<RestaurantList />} />
        <Route path="/restaurants/:id" element={<RestaurantDetail />} />
      </Route>

      <Route element={<GuestRoute />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={[ROLES.CUSTOMER]} />}>
        <Route path="/customer" element={<CustomerLayout />}>
          <Route index element={<Navigate to="/restaurants" replace />} />
        </Route>
        <Route element={<CustomerLayout />}>
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/payment/:id" element={<PaymentResult />} />
          <Route path="/orders/:id" element={<OrderConfirmation />} />
          <Route path="/orders/:id/track" element={<OrderTracking />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={[ROLES.RESTAURANT]} />}>
        <Route path="/restaurant" element={<RestaurantLayout />}>
          <Route index element={<Overview />} />
          <Route path="orders" element={<Orders />} />
          <Route path="history" element={<OrderHistory />} />
          <Route path="menu" element={<MenuManager />} />
          <Route path="profile" element={<Profile />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={[ROLES.ADMIN]} />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="restaurants" element={<AdminRestaurants />} />
          <Route path="restaurants/:id" element={<RestaurantPerformance />} />
          <Route path="revenue" element={<Revenue />} />
          <Route path="settlements" element={<Settlements />} />
          <Route path="reports" element={<Reports />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={Object.values(ROLES)} />}>
        <Route element={<DashboardLayout links={[]} home="/" />}>
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route path="/home" element={<Navigate to="/" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
