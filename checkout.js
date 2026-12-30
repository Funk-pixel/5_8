'use strict';
const phoneInput = document.querySelector('#phone');
const checkoutError = document.querySelector('#checkoutError');
const orderButton = document.querySelector('#order');
const cartDialog = document.querySelector('#cartDialog');

async function submitOrder({login, cart, address, clearCart, formatPrice}) {
  if (!login || !cart.length) return;
  const phone = phoneInput.value.trim();
  const digits = phone.replace(/\D/g, '');
  checkoutError.textContent = '';
  if (!/^[+\d\s()\-]+$/.test(phone) || digits.length < 9 || digits.length > 15) {
    checkoutError.textContent = 'Введіть правильний номер телефону';
    phoneInput.focus();
    return;
  }
  orderButton.disabled = true;
  orderButton.textContent = 'Збереження...';
  try {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({customer: login, phone, address, items: cart})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Помилка оформлення');
    clearCart();
    phoneInput.value = '';
    cartDialog.close();
    alert('Замовлення №' + data.order_id + ' збережено! Сума: ' + formatPrice(data.total));
  } catch (error) {
    checkoutError.textContent = error.message || 'Не вдалося оформити замовлення';
  } finally {
    orderButton.textContent = 'Оформити замовлення';
    orderButton.disabled = false;
  }
}
export {submitOrder};
