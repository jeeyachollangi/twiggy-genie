import { config } from '../config.js';
import { advanceActiveOrders } from '../services/orderService.js';

let timer: NodeJS.Timeout | null = null;

export function startOrderSimulator() {
  if (!config.enableOrderSimulator || timer) return;

  console.log(
    `[simulator] Order lifecycle simulator running every ${config.orderSimulatorIntervalMs}ms`
  );

  timer = setInterval(async () => {
    try {
      const count = await advanceActiveOrders();
      if (count > 0) {
        console.log(`[simulator] Advanced ${count} active order(s) to next lifecycle stage.`);
      }
    } catch (err) {
      console.error('[simulator] Failed to advance orders:', err);
    }
  }, config.orderSimulatorIntervalMs);
}

export function stopOrderSimulator() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
