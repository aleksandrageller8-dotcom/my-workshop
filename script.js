
const addButton = document.getElementById("addProduct");
const productList = document.getElementById("productList");
const searchInput = document.getElementById("searchInput");

const productsTab = document.getElementById("productsTab");
const salesTab = document.getElementById("salesTab");
const productsSection = document.getElementById("productsSection");
const salesSection = document.getElementById("salesSection");
const salesList = document.getElementById("salesList");

let products = [];
let sales = [];
let currentPhoto = "";
let editingIndex = null;

function loadData(key, fallback) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data) ? data : fallback;
  } catch (error) {
    return fallback;
  }
}

products = loadData("myWorkshopProducts", []);
sales = loadData("myWorkshopSales", []);

// Добавляем идентификаторы старым товарам
products.forEach((product, index) => {
  if (!product.id) {
    product.id = "product-" + Date.now() + "-" + index;
  }
  if (!product.type) {
    product.type = "ordinary";
  }
  if (!Number.isFinite(Number(product.quantity))) {
    product.quantity = 1;
  }
});

function saveProducts() {
  localStorage.setItem("myWorkshopProducts", JSON.stringify(products));
}

function saveSales() {
  localStorage.setItem("myWorkshopSales", JSON.stringify(sales));
}

function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, function(char) {
    const symbols = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };
    return symbols[char];
  });
}

function money(value) {
  return Number(value || 0).toLocaleString("ru-RU") + " ₽";
}

function formatDate(value) {
  return new Date(value).toLocaleString("ru-RU");
}

function updateSummary() {
  const totalProducts = products.length;

  const totalQuantity = products.reduce(
    (sum, product) => sum + Number(product.quantity || 0),
    0
  );

  const stockValue = products.reduce(
    (sum, product) =>
      sum + Number(product.buyPrice || 0) *
      Number(product.quantity || 0),
    0
  );

  const totalRevenue = sales.reduce(
    (sum, sale) => sale.cancelled
      ? sum
      : sum + Number(sale.total || 0),
    0
  );

  document.getElementById("totalProducts").textContent = totalProducts;
  document.getElementById("totalQuantity").textContent = totalQuantity;
  document.getElementById("stockValue").textContent = money(stockValue);
  document.getElementById("totalRevenue").textContent = money(totalRevenue);
}

function showProducts() {
  const search = searchInput.value.trim().toLowerCase();

  const filteredProducts = products
    .map((product, index) => ({ product, index }))
    .filter(({ product }) =>
      String(product.name || "").toLowerCase().includes(search) ||
      String(product.category || "").toLowerCase().includes(search)
    );

  updateSummary();

  if (filteredProducts.length === 0) {
    productList.innerHTML = products.length === 0
      ? '<p class="empty-message">Пока товаров нет. Нажми «Новый товар».</p>'
      : '<p class="empty-message">Ничего не найдено.</p>';
    return;
  }

  productList.innerHTML = filteredProducts.map(({ product, index }) => {
    const photo = product.photo
      ? `<img class="product-photo" src="${safeText(product.photo)}" alt="Фото товара">`
      : '<div class="product-photo"></div>';

    const quantity = Number(product.quantity || 0);
    const lowStock = quantity <= 2;

    return `
      <div class="product-card">
        ${photo}

        <div class="product-info">
          <h3>${safeText(product.name)}</h3>
          <p>Категория: ${safeText(product.category)}</p>
          <p>Тип: ${product.type === "unique" ? "Уникальное изделие" : "Обычный товар"}</p>
          <p>Закупка: ${money(product.buyPrice)}</p>
          <p>Продажа: ${money(product.sellPrice)}</p>
          <p class="${lowStock ? "low-stock" : ""}">
            Остаток: ${quantity} шт.
            ${lowStock ? " — мало товара!" : ""}
          </p>

          <div class="product-actions">
            <button class="sell-button" data-action="sell" data-index="${index}">
              Продать
            </button>
            <button class="edit-button" data-action="edit" data-index="${index}">
              Редактировать
            </button>
            <button class="delete-button" data-action="delete" data-index="${index}">
              Удалить
            </button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function showForm(index = null) {
  editingIndex = index;
  const isEditing = index !== null;

  const product = isEditing ? products[index] : {
    name: "",
    category: "",
    buyPrice: "",
    sellPrice: "",
    quantity: 1,
    type: "ordinary",
    photo: ""
  };

  currentPhoto = product.photo || "";

  productList.innerHTML = `
    <div class="product-form">
      <h3>${isEditing ? "Редактировать товар" : "Новый товар"}</h3>

      <label for="productName">Название товара</label>
      <input id="productName" type="text"
        value="${safeText(product.name)}"
        placeholder="Например, Керамическая ваза">

      <label for="productCategory">Категория</label>
      <input id="productCategory" type="text"
        value="${safeText(product.category)}"
        placeholder="Например, Керамика">

      <label for="productType">Тип товара</label>
      <select id="productType">
        <option value="ordinary" ${product.type !== "unique" ? "selected" : ""}>
          Обычный товар
        </option>
        <option value="unique" ${product.type === "unique" ? "selected" : ""}>
          Уникальное изделие
        </option>
      </select>

      <label for="buyPrice">Закупочная цена (₽)</label>
      <input id="buyPrice" type="number" min="0" step="0.01"
        value="${product.buyPrice}">

      <label for="sellPrice">Цена продажи (₽)</label>
      <input id="sellPrice" type="number" min="0" step="0.01"
        value="${product.sellPrice}">

      <label for="quantity">Количество</label>
      <input id="quantity" type="number" min="1" step="1"
        value="${product.quantity}">

      <label for="productPhoto">Фотография товара</label>
      <input id="productPhoto" type="file" accept="image/*">

      <img id="photoPreview" class="photo-preview"
        src="${currentPhoto || ""}"
        alt="Предпросмотр фото"
        style="display: ${currentPhoto ? "block" : "none"}">

      <div class="form-actions">
        <button id="saveProduct" class="save-button">
          ${isEditing ? "Сохранить изменения" : "Сохранить товар"}
        </button>
        <button id="cancelForm" class="cancel-button">Отмена</button>
      </div>
    </div>
  `;

  document.getElementById("productPhoto").addEventListener("change", function() {
    const file = this.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Выбери файл изображения.");
      return;
    }

    const reader = new FileReader();

    reader.onload = function(event) {
      const image = new Image();

      image.onload = function() {
        const maxSize = 1000;
        const scale = Math.min(
          1,
          maxSize / Math.max(image.width, image.height)
        );

        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);

        canvas.getContext("2d").drawImage(
          image, 0, 0, canvas.width, canvas.height
        );

        currentPhoto = canvas.toDataURL("image/jpeg", 0.75);

        const preview = document.getElementById("photoPreview");
        preview.src = currentPhoto;
        preview.style.display = "block";
      };

      image.src = event.target.result;
    };

    reader.readAsDataURL(file);
  });

  document.getElementById("cancelForm").addEventListener("click", showProducts);

  document.getElementById("saveProduct").addEventListener("click", function() {
    const name = document.getElementById("productName").value.trim();
    const category = document.getElementById("productCategory").value.trim();
    const buyValue = document.getElementById("buyPrice").value;
    const sellValue = document.getElementById("sellPrice").value;
    const quantityValue = document.getElementById("quantity").value;

    const buyPrice = Number(buyValue);
    const sellPrice = Number(sellValue);
    let quantity = Number(quantityValue);
    const type = document.getElementById("productType").value;

    if (
      !name || !category ||
      buyValue === "" || sellValue === "" || quantityValue === "" ||
      !Number.isFinite(buyPrice) || !Number.isFinite(sellPrice) ||
      !Number.isInteger(quantity) ||
      buyPrice < 0 || sellPrice < 0 || quantity < 1
    ) {
      alert("Проверь поля. Количество должно быть целым числом больше нуля.");
      return;
    }

    if (type === "unique") {
      quantity = 1;
    }

    const newProduct = {
      id: isEditingId(),
      name,
      category,
      buyPrice,
      sellPrice,
      quantity,
      type,
      photo: currentPhoto
    };

    try {
      if (editingIndex !== null) {
        newProduct.id = products[editingIndex].id;
        products[editingIndex] = newProduct;
      } else {
        products.push(newProduct);
      }

      saveProducts();
      showProducts();
    } catch (error) {
      alert("Не удалось сохранить товар. Возможно, память браузера заполнена.");
    }
  });

  function isEditingId() {
    return isEditing ? product.id : "product-" + Date.now() + "-" + Math.random();
  }
}

function showSaleForm(index) {
  const product = products[index];

  if (Number(product.quantity) <= 0) {
    alert("Этого товара нет в наличии.");
    return;
  }

  const isUnique = product.type === "unique";
  const maxQuantity = Number(product.quantity);

  productList.innerHTML = `
    <div class="product-form">
      <h3>Продажа товара</h3>
      <p><strong>${safeText(product.name)}</strong></p>
      <p>Цена за единицу: ${money(product.sellPrice)}</p>
      <p>Доступно: ${maxQuantity} шт.</p>

      <label for="saleQuantity">Количество</label>
      <input
        id="saleQuantity"
        type="number"
        min="1"
        max="${maxQuantity}"
        step="1"
        value="1"
        ${isUnique ? "disabled" : ""}
      >

      <div class="form-actions">
        <button id="confirmSale" class="save-button">Подтвердить продажу</button>
        <button id="cancelSaleForm" class="cancel-button">Отмена</button>
      </div>
    </div>
  `;

  document.getElementById("cancelSaleForm").addEventListener("click", showProducts);

  document.getElementById("confirmSale").addEventListener("click", function() {
    const quantity = isUnique
      ? 1
      : Number(document.getElementById("saleQuantity").value);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > Number(product.quantity)
    ) {
      alert("Проверь количество. На складе недостаточно товара.");
      return;
    }

    const sale = {
      id: "sale-" + Date.now() + "-" + Math.random(),
      productId: product.id,
      productName: product.name,
      quantity,
      unitPrice: Number(product.sellPrice),
      total: Number(product.sellPrice) * quantity,
      date: new Date().toISOString(),
      cancelled: false
    };

    product.quantity = Number(product.quantity) - quantity;

    try {
      sales.unshift(sale);
      saveProducts();
      saveSales();
      showProducts();
      alert("Продажа оформлена!");
    } catch (error) {
      product.quantity = Number(product.quantity) + quantity;
      sales.shift();
      alert("Не удалось сохранить продажу. Попробуй ещё раз.");
    }
  });
}

function showSales() {
  updateSummary();

  if (sales.length === 0) {
    salesList.innerHTML =
      '<p class="empty-message">Продаж пока нет.</p>';
    return;
  }

  salesList.innerHTML = sales.map((sale, index) => `
    <div class="sale-card ${sale.cancelled ? "cancelled" : ""}">
      <h3>${safeText(sale.productName)}</h3>
      <p>Дата: ${formatDate(sale.date)}</p>
      <p>Количество: ${sale.quantity} шт.</p>
      <p>Цена за единицу: ${money(sale.unitPrice)}</p>
      <p class="sale-total">Сумма: ${money(sale.total)}</p>
      <p class="sale-status">
        ${sale.cancelled ? "Продажа отменена" : "Продажа оформлена"}
      </p>

      ${!sale.cancelled ? `
        <button class="cancel-sale-button"
          data-action="cancel-sale" data-index="${index}">
          Отменить продажу
        </button>
      ` : ""}
    </div>
  `).join("");
}

function cancelSale(index) {
  const sale = sales[index];

  if (!sale || sale.cancelled) return;

  if (!confirm("Отменить продажу и вернуть товар на склад?")) {
    return;
  }

  const product = products.find(item => item.id === sale.productId);

  if (!product) {
    alert("Не найден исходный товар. Восстановить остаток автоматически не удалось.");
    return;
  }

  product.quantity = Number(product.quantity) + Number(sale.quantity);

  sale.cancelled = true;
  sale.cancelledAt = new Date().toISOString();

  try {
    saveProducts();
    saveSales();
    showSales();
  } catch (error) {
    product.quantity = Number(product.quantity) - Number(sale.quantity);
    sale.cancelled = false;
    delete sale.cancelledAt;
    alert("Не удалось сохранить отмену. Попробуй ещё раз.");
  }
}

addButton.addEventListener("click", function() {
  showForm();
});

searchInput.addEventListener("input", showProducts);

productList.addEventListener("click", function(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const index = Number(button.dataset.index);
  const action = button.dataset.action;

  if (!Number.isInteger(index) || !products[index]) return;

  if (action === "edit") {
    showForm(index);
  }

  if (action === "sell") {
    showSaleForm(index);
  }

  if (action === "delete") {
    const hasActiveSales = sales.some(sale =>
      sale.productId === products[index].id && !sale.cancelled
    );

    if (hasActiveSales) {
      alert("Сначала отмени связанные продажи. После этого товар можно удалить.");
      return;
    }

    if (confirm("Точно удалить этот товар?")) {
      products.splice(index, 1);
      saveProducts();
      showProducts();
    }
  }
});

salesList.addEventListener("click", function(event) {
  const button = event.target.closest("button[data-action='cancel-sale']");
  if (!button) return;

  const index = Number(button.dataset.index);
  if (!Number.isInteger(index) || !sales[index]) return;

  cancelSale(index);
});

productsTab.addEventListener("click", function() {
  productsSection.hidden = false;
  salesSection.hidden = true;
  productsTab.classList.add("active");
  salesTab.classList.remove("active");
  showProducts();
});

salesTab.addEventListener("click", function() {
  productsSection.hidden = true;
  salesSection.hidden = false;
  salesTab.classList.add("active");
  productsTab.classList.remove("active");
  showSales();
});

// Сохраняем идентификаторы старых товаров
saveProducts();

// Показываем каталог при открытии
showProducts();
