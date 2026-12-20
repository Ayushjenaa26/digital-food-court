const Order = require('../models/Order');
const RestaurantOrder = require('../models/RestaurantOrder');
const AppError = require('../utils/AppError');
const { changeStatus } = require('./restaurantOrder.service');
const notifications = require('./notification.service');

// A customer may cancel only while NO restaurant has accepted anything yet. Each restaurant order is turned down
// through the normal rejection path, so the refund, commission reversal and parent status all stay consistent.
async function cancelOrder(customerId, orderId) {
  const order = await Order.findOne({ _id: orderId, customerId }); // other customers' orders look missing
  if (!order) throw new AppError('Order not found', 404);
  const kids = await RestaurantOrder.find({ parentOrderId: order._id });
  if (kids.some((k) => k.preparationStatus !== 'PENDING')) throw new AppError('Too late to cancel: a restaurant has already started on this order', 409);

  let refunded = 0, cancelled = 0;
  for (const k of kids) {
    try {
      const r = await changeStatus(k.restaurantId, k._id, 'REJECTED', 'Cancelled by the customer', { by: 'CUSTOMER' });
      refunded += r.refund.amount;
      cancelled++;
    } catch (err) {
      if (err.statusCode !== 409) throw err; // a restaurant accepted it a moment ago
    }
  }
  if (cancelled) await notifications.orderCancelledByCustomer(order._id, refunded);
  if (cancelled < kids.length) throw new AppError(`Only ${cancelled} of ${kids.length} restaurant orders could be cancelled: the others were just accepted`, 409);
  return { refunded, cancelled };
}

module.exports = { cancelOrder };
