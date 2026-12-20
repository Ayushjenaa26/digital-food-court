import { Link, useParams } from 'react-router-dom'
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react'
import useFetch from '../../hooks/useFetch'
import Spinner from '../../components/Spinner'
import DevPaymentBanner from '../../components/DevPaymentBanner'
import { getPayment } from '../../services/checkoutService'
import { getErrorMessage } from '../../services/api'
import { formatPrice } from '../../utils/format'

export default function PaymentResult() {
  const { id } = useParams()
  const { data: p, error, loading } = useFetch(() => getPayment(id), id)

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>
  if (error) return <p className="text-center text-red-600">{getErrorMessage(error, 'Payment not found')}</p>

  const success = p.status === 'SUCCESS'
  const refunded = p.status === 'REFUNDED' || p.status === 'PARTIALLY_REFUNDED'
  const Icon = success ? CheckCircle2 : refunded ? RotateCcw : XCircle
  const tone = success ? 'text-green-600' : refunded ? 'text-amber-600' : 'text-red-600'
  const title = success ? 'Payment successful' : refunded ? 'Payment refunded' : 'Payment failed'

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center" data-testid="payment-result" data-status={p.status}>
        <Icon className={`mx-auto ${tone}`} size={56} />
        <h1 className="mt-3 text-2xl font-bold text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {success && 'Your order has been placed.'}
          {p.status === 'FAILED' && 'You were not charged and no order was created. Your cart is unchanged.'}
          {refunded && 'The order could not be placed, so the payment was refunded.'}
        </p>
        {p.failureReason && !success && <p className="mt-2 text-sm font-medium text-red-700">{p.failureReason}</p>}

        <dl className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-left text-sm">
          <div className="flex justify-between gap-3"><dt className="text-slate-500">Amount</dt><dd className="font-semibold tabular-nums">{formatPrice(p.amount)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-500">Transaction ID</dt><dd className="font-mono text-xs" data-testid="txn-id">{p.transactionId}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-500">Method</dt><dd>{p.paymentMethod}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-500">Status</dt><dd className="font-semibold">{p.status}</dd></div>
        </dl>

        <div className="mt-6 flex flex-col gap-2">
          {success && p.orderId && <Link to={`/orders/${p.orderId}`} className="rounded-lg bg-orange-500 px-4 py-2.5 font-semibold text-white hover:bg-orange-600">View order confirmation</Link>}
          {!success && <Link to="/checkout" className="rounded-lg bg-orange-500 px-4 py-2.5 font-semibold text-white hover:bg-orange-600">{refunded ? 'Back to checkout' : 'Try again'}</Link>}
          <Link to={success ? '/restaurants' : '/cart'} className="rounded-lg border border-slate-300 px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-50">{success ? 'Continue shopping' : 'Back to cart'}</Link>
        </div>
      </div>
      {p.simulated && <DevPaymentBanner />}
    </div>
  )
}
