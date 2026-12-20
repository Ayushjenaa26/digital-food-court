// Creates persistent notifications (MongoDB) and pushes them live (Socket.IO).
// Nothing here may ever make the business action fail: errors are logged and swallowed.
const Notification = require('../models/Notification');
const User = require('../models/User');
const Order = require('../models/Order');
const RestaurantOrder = require('../models/RestaurantOrder');
const Restaurant = require('../models/Restaurant');
const socket = require('../config/socket');
const { ROLES } = require('../utils/constants');

const rupees = (p) => `₹${(p / 100).toFixed(p % 100 ? 2 : 0)}`;
const safe = (label, fn) => async (...args) => {
  try { return await fn(...args); } catch (err) { console.error(`[notifications] ${label} failed: ${err.message}`); return null; }
};

// One record per recipient. A duplicate event (same dedupeKey) is ignored, so nobody is notified twice.
async function notify(userIds, { type, title, message, link = '', data = {}, dedupe }) {
  const created = [];
  for (const userId of userIds) {
    try {
      const doc = await Notification.create({ userId, type, title, message, link, data, dedupeKey: `${type}:${dedupe}` });
      created.push(doc);
      socket.emit(`user:${userId}`, 'notification', doc.toJSON());
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  return created;
}

const restaurantUsers = (restaurantId) => User.find({ role: ROLES.RESTAURANT, restaurantId, isActive: true }).distinct('_id');

// Light "something changed" signal for open screens. Carries ids and statuses only; screens reload from the API.
function broadcast({ customerId, restaurantId, orderId, orderNumber, restaurantOrderId, status, overallStatus }) {
  const payload = { orderId: String(orderId), orderNumber, restaurantOrderId: restaurantOrderId && String(restaurantOrderId), status, overallStatus };
  if (customerId) socket.emit(`customer:${customerId}`, 'order:update', payload);
  if (restaurantId) socket.emit(`restaurant:${restaurantId}`, 'order:update', payload);
  socket.emit('admin', 'order:update', payload);
}

const orderPlaced = safe('orderPlaced', async (orderId) => {
  const order = await Order.findById(orderId);
  const children = await RestaurantOrder.find({ parentOrderId: orderId }).sort({ orderNumber: 1 });
  await notify([order.customerId], {
    type: 'ORDER_CONFIRMED', title: 'Order confirmed', dedupe: String(order._id),
    message: `Order ${order.orderNumber} is confirmed and sent to ${children.map((c) => c.restaurantNameSnapshot).join(', ')}.`,
    link: `/orders/${order._id}/track`, data: { orderId: order._id, orderNumber: order.orderNumber },
  });
  for (const c of children) {
    const qty = c.items.reduce((s, i) => s + i.quantity, 0);
    await notify(await restaurantUsers(c.restaurantId), {
      type: 'NEW_ORDER', title: 'New order', dedupe: String(c._id),
      message: `${c.orderNumber}: ${qty} item${qty === 1 ? '' : 's'}, ${rupees(c.subtotal)}.`,
      link: '/restaurant/orders', data: { orderId: order._id, restaurantOrderId: c._id, orderNumber: c.orderNumber },
    });
    broadcast({ customerId: order.customerId, restaurantId: c.restaurantId, orderId: order._id, orderNumber: order.orderNumber, restaurantOrderId: c._id, status: 'PENDING', overallStatus: order.overallStatus });
  }
});

// Each restaurant order is announced on its own: the customer collects from every restaurant separately.
const statusChanged = safe('statusChanged', async (result, { by } = {}) => {
  const child = await RestaurantOrder.findById(result.id);
  const order = await Order.findById(child.parentOrderId);
  const name = child.restaurantNameSnapshot;
  const data = { orderId: order._id, restaurantOrderId: child._id, orderNumber: order.orderNumber };
  const link = `/orders/${order._id}/track`;
  const toCustomer = (spec) => notify([order.customerId], { link, data, dedupe: String(child._id), ...spec });

  switch (result.status) {
    case 'ACCEPTED':
      await toCustomer({ type: 'ORDER_ACCEPTED', title: 'Order accepted', message: `${name} accepted your order.` });
      break;
    case 'PREPARING':
      await toCustomer({ type: 'PREPARATION_STARTED', title: 'Preparation started', message: `${name} has started preparing your food.` });
      break;
    case 'READY_FOR_PICKUP': {
      const where = (await Restaurant.findById(child.restaurantId).select('location'))?.location;
      await toCustomer({ type: 'FOOD_READY', title: 'Food is ready', message: `Your food from ${name} is ready. Collect it from ${name}${where ? ` (${where})` : ''}.` });
      break;
    }
    case 'COMPLETED':
      await toCustomer({ type: 'ORDER_COLLECTED', title: 'Order collected', message: `Your order from ${name} was collected. Enjoy your meal!` });
      break;
    case 'REJECTED':
      if (by === 'CUSTOMER') {
        await notify(await restaurantUsers(child.restaurantId), {
          type: 'CUSTOMER_CANCELLED', title: 'Order cancelled by the customer', dedupe: String(child._id),
          message: `${child.orderNumber} was cancelled by the customer. No need to prepare it.`, link: '/restaurant/orders', data,
        });
      } else {
        await toCustomer({ type: 'ORDER_REJECTED', title: 'Order rejected', message: `${name} could not take your order: ${child.rejectionReason}. Refund: ${rupees(child.refundedAmount)} (simulated).` });
      }
      break;
    default:
  }

  // Parent order: every restaurant order that was not rejected has been collected.
  if (result.overallStatus === 'COMPLETED' && result.previousOverall !== 'COMPLETED') {
    await notify([order.customerId], {
      type: 'ORDER_COMPLETED', title: 'Order complete', dedupe: String(order._id), link, data: { orderId: order._id, orderNumber: order.orderNumber },
      message: `All parts of order ${order.orderNumber} have been collected.`,
    });
  }
  broadcast({ customerId: order.customerId, restaurantId: child.restaurantId, orderId: order._id, orderNumber: order.orderNumber, restaurantOrderId: child._id, status: result.status, overallStatus: result.overallStatus });
});

const orderCancelledByCustomer = safe('orderCancelled', async (orderId, refunded) => {
  const order = await Order.findById(orderId);
  await notify([order.customerId], {
    type: 'ORDER_CANCELLED', title: 'Order cancelled', dedupe: String(order._id), link: `/orders/${order._id}/track`, data: { orderId: order._id, orderNumber: order.orderNumber },
    message: `Order ${order.orderNumber} was cancelled. Refund: ${rupees(refunded)} (simulated).`,
  });
});

module.exports = { notify, orderPlaced, statusChanged, orderCancelledByCustomer };
