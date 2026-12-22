
const aw = window.workshopAppwrite;

if (!aw || !aw.account || !aw.tablesDB) {
  alert("Не удалось подключиться к Appwrite. Обнови страницу.");
  throw new Error("Appwrite не инициализирован.");
}

const { account, tablesDB, storage, DATABASE_ID, TABLE_ID, BUCKET_ID } = aw;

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
let selectedPhotoChanged = false;
let editingIndex = null;
let loading = true;

const PHOTO_KEY = "myWorkshopPhotoCache";

function photoCache() {
  try {
    return JSON.parse(localStorage.getItem(PHOTO_KEY) || "{}");
  } catch {
    return {};
  }
}

function savePhoto(id, photo) {
  if (!photo) return;
  const cache = photoCache();
  cache[id] = photo;
  try {
    localStorage.setItem(PHOTO_KEY, JSON.stringify(cache));
  } catch (error) {
    console.warn("Не удалось сохранить фотографию локально.", error);
  }
}

async function uploadPhoto(dataUrl) {
  if (!storage || !BUCKET_ID) {
    throw new Error("Облачное хранилище фотографий не подключено.");
  }

  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const file = new File([blob], "product-photo.jpg", {
    type: blob.type || "image/jpeg"
  });

  const uploaded = await storage.createFile({
    bucketId: BUCKET_ID,
    fileId: Appwrite.ID.unique(),
    file
  });

  return uploaded.$id;
}

async function migrateCachedPhotos(rows) {
  if (!storage || !BUCKET_ID) return;

  const cache = photoCache();

  for (const row of rows) {
    if (isSaleRow(row) || row.photo_id) continue;

    const oldPhoto = cache[row.$id];
    if (!oldPhoto || !oldPhoto.startsWith("data:image/")) continue;

    try {
      const photoId = await uploadPhoto(oldPhoto);

      await tablesDB.updateRow({
        databaseId: DATABASE_ID,
        tableId: TABLE_ID,
        rowId: row.$id,
        data: { photo_id: photoId }
      });

      row.photo_id = photoId;
    } catch (error) {
      console.warn("Не удалось перенести фотографию товара " + row.name, error);
    }
  }
}

function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function money(value) {
  return Number(value || 0).toLocaleString("ru-RU") + " ₽";
}

function formatDate(value) {
  return new Date(value).toLocaleString("ru-RU");
}

function makeLegacyId(prefix, value) {
  let hash = 2166136261;
  const str = String(value);

  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  return prefix + (hash >>> 0).toString(36);
}

function localProducts() {
  try {
    const data = JSON.parse(localStorage.getItem("myWorkshopProducts"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function localSales() {
  try {
    const data = JSON.parse(localStorage.getItem("myWorkshopSales"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function productData(product) {
  return {
    name: String(product.name || ""),
    category: String(product.category || ""),
    zakup: Number(product.buyPrice || 0),
    prodazha: Number(product.sellPrice || 0),
    kolvo: Number(product.quantity || 0),
    product_type: product.type === "unique" ? "unique" : "ordinary",
    photo_id: String(product.photoId || ""),
    record_type: "product",
    product_id: String(product.legacyId || ""),
    product_name: String(product.name || ""),
    quantity: Number(product.quantity || 0),
    unit_price: Number(product.sellPrice || 0),
    unit_cost: Number(product.buyPrice || 0),
    total: 0,
    date: "",
    cancelled: false
  };
}

function saleData(sale, productRowId) {
  const unitPrice = Number(sale.unitPrice || 0);
  const unitCost = Number(sale.unitCostAtSale || 0);
  const quantity = Number(sale.quantity || 0);

  return {
    name: String(sale.productName || "Продажа"),
    category: "Продажа",
    zakup: unitCost,
    prodazha: unitPrice,
    kolvo: quantity,
    product_type: "sale",
    photo_id: "",
    record_type: "sale",
    product_id: String(productRowId || ""),
    product_name: String(sale.productName || ""),
    quantity,
    unit_price: unitPrice,
    unit_cost: unitCost,
    total: Number(sale.total || unitPrice * quantity),
    date: String(sale.date || new Date().toISOString()),
    cancelled: Boolean(sale.cancelled)
  };
}

async function listAllRows() {
  const result = await tablesDB.listRows({
    databaseId: DATABASE_ID,
    tableId: TABLE_ID,
    queries: [Appwrite.Query.limit(500)]
  });

  return result.rows || [];
}

function isSaleRow(row) {
  return row.record_type === "sale" || row.product_type === "sale";
}

function mapProduct(row) {
  const cache = photoCache();

  return {
    id: row.$id,
    name: row.name || "",
    category: row.category || "",
    buyPrice: Number(row.zakup || 0),
    sellPrice: Number(row.prodazha || 0),
    quantity: Number(row.kolvo || 0),
    type: row.product_type === "unique" ? "unique" : "ordinary",
    photoId: row.photo_id || "",
    photo: row.photo_id && storage && BUCKET_ID
      ? storage.getFileView({ bucketId: BUCKET_ID, fileId: row.photo_id })
      : (cache[row.$id] || "")
  };
}

function mapSale(row) {
  return {
    id: row.$id,
    productId: row.product_id || "",
    productName: row.product_name || row.name || "",
    quantity: Number(row.quantity || row.kolvo || 0),
    unitPrice: Number(row.unit_price || row.prodazha || 0),
    unitCostAtSale: Number(row.unit_cost || row.zakup || 0),
    total: Number(row.total || 0),
    date: row.date || row.$createdAt,
    cancelled: Boolean(row.cancelled)
  };
}

async function migrateOldData(rows) {
  const oldProducts = localProducts();
  const oldSales = localSales();

  const productRows = rows.filter(row => !isSaleRow(row));
  const saleRows = rows.filter(isSaleRow);

  const localToCloud = new Map();

  // Переносим старые товары без создания повторных записей.
  for (const old of oldProducts) {
    const legacyId = String(old.id || "");
    let found = productRows.find(row =>
      row.product_id && row.product_id === legacyId
    );

    if (!found) {
      found = productRows.find(row =>
        String(row.name || "").trim().toLowerCase() ===
          String(old.name || "").trim().toLowerCase() &&
        String(row.category || "").trim().toLowerCase() ===
          String(old.category || "").trim().toLowerCase()
      );
    }

    if (found) {
      if (legacyId) localToCloud.set(legacyId, found.$id);
      if (old.photo) savePhoto(found.$id, old.photo);
      continue;
    }

    const rowId = makeLegacyId("oldp_", legacyId || old.name);

    try {
      const created = await tablesDB.createRow({
        databaseId: DATABASE_ID,
        tableId: TABLE_ID,
        rowId,
        data: productData({
          ...old,
          legacyId
        })
      });

      productRows.push(created);
      if (legacyId) localToCloud.set(legacyId, created.$id);
      if (old.photo) savePhoto(created.$id, old.photo);
    } catch (error) {
      if (legacyId) {
        const alreadyCreated = productRows.find(row => row.$id === rowId);
        if (alreadyCreated) localToCloud.set(legacyId, rowId);
        else throw error;
      }
    }
  }

  // Переносим старую историю продаж.
  // Остатки повторно не уменьшаем: они уже сохранены в товарах.
  for (const old of oldSales) {
    const legacySaleId = String(old.id || "");
    if (!legacySaleId) continue;

    const rowId = makeLegacyId("olds_", legacySaleId);

    if (saleRows.some(row => row.$id === rowId)) continue;

    let cloudProductId = localToCloud.get(String(old.productId || ""));

    if (!cloudProductId) {
      const found = productRows.find(row =>
        String(row.name || "").trim().toLowerCase() ===
        String(old.productName || "").trim().toLowerCase()
      );
      if (found) cloudProductId = found.$id;
    }

    try {
      const created = await tablesDB.createRow({
        databaseId: DATABASE_ID,
        tableId: TABLE_ID,
        rowId,
        data: saleData(old, cloudProductId)
      });

      saleRows.push(created);
    } catch (error) {
      const alreadyCreated = saleRows.some(row => row.$id === rowId);
      if (!alreadyCreated) throw error;
    }
  }
}

function updateSummary() {
  const totalProducts = products.length;

  const totalQuantity = products.reduce(
    (sum, p) => sum + Number(p.quantity || 0), 0
  );

  const stockValue = products.reduce(
    (sum, p) => sum + Number(p.buyPrice || 0) * Number(p.quantity || 0), 0
  );

  const totalRevenue = sales.reduce(
    (sum, s) => s.cancelled ? sum : sum + Number(s.total || 0), 0
  );

  document.getElementById("totalProducts").textContent = totalProducts;
  document.getElementById("totalQuantity").textContent = totalQuantity;
  document.getElementById("stockValue").textContent = money(stockValue);
  document.getElementById("totalRevenue").textContent = money(totalRevenue);
}

function showProducts() {
  if (loading) return;

  const search = searchInput.value.trim().toLowerCase();

  const filtered = products
    .map((product, index) => ({ product, index }))
    .filter(({ product }) =>
      String(product.name).toLowerCase().includes(search) ||
      String(product.category).toLowerCase().includes(search)
    );

  updateSummary();

  if (!filtered.length) {
    productList.innerHTML = products.length
      ? '<p class="empty-message">Ничего не найдено.</p>'
      : '<p class="empty-message">Пока товаров нет. Нажми «Новый товар».</p>';
    return;
  }

  productList.innerHTML = filtered.map(({ product, index }) => {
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
            Остаток: ${quantity} шт. ${lowStock ? "— мало товара!" : ""}
          </p>
          <div class="product-actions">
            <button class="sell-button" data-action="sell" data-index="${index}">Продать</button>
            <button class="edit-button" data-action="edit" data-index="${index}">Редактировать</button>
            <button class="delete-button" data-action="delete" data-index="${index}">Удалить</button>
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
  selectedPhotoChanged = false;

  productList.innerHTML = `
    <div class="product-form">
      <h3>${isEditing ? "Редактировать товар" : "Новый товар"}</h3>

      <label for="productName">Название товара</label>
      <input id="productName" type="text" value="${safeText(product.name)}">

      <label for="productCategory">Категория</label>
      <input id="productCategory" type="text" value="${safeText(product.category)}">

      <label for="productType">Тип товара</label>
      <select id="productType">
        <option value="ordinary" ${product.type !== "unique" ? "selected" : ""}>Обычный товар</option>
        <option value="unique" ${product.type === "unique" ? "selected" : ""}>Уникальное изделие</option>
      </select>

      <label for="buyPrice">Закупочная цена (₽)</label>
      <input id="buyPrice" type="number" min="0" step="0.01" value="${product.buyPrice}">

      <label for="sellPrice">Цена продажи (₽)</label>
      <input id="sellPrice" type="number" min="0" step="0.01" value="${product.sellPrice}">

      <label for="quantity">Количество</label>
      <input id="quantity" type="number" min="1" step="1" value="${product.quantity}">

      <label for="productPhoto">Фотография товара</label>
      <input id="productPhoto" type="file" accept="image/*">

      <img id="photoPreview" class="photo-preview"
        src="${currentPhoto || ""}" alt="Предпросмотр фото"
        style="display:${currentPhoto ? "block" : "none"}">

      <div class="form-actions">
        <button id="saveProduct" class="save-button">${isEditing ? "Сохранить изменения" : "Сохранить товар"}</button>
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

    reader.onload = event => {
      const image = new Image();

      image.onload = () => {
        const maxSize = 1000;
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");

        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);

        canvas.getContext("2d").drawImage(
          image, 0, 0, canvas.width, canvas.height
        );

        currentPhoto = canvas.toDataURL("image/jpeg", 0.75);
        selectedPhotoChanged = true;

        const preview = document.getElementById("photoPreview");
        preview.src = currentPhoto;
        preview.style.display = "block";
      };

      image.src = event.target.result;
    };

    reader.readAsDataURL(file);
  });

  document.getElementById("cancelForm").addEventListener("click", showProducts);

  document.getElementById("saveProduct").addEventListener("click", async () => {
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
      !name || !category || buyValue === "" || sellValue === "" ||
      quantityValue === "" || !Number.isFinite(buyPrice) ||
      !Number.isFinite(sellPrice) || !Number.isInteger(quantity) ||
      buyPrice < 0 || sellPrice < 0 || quantity < 1
    ) {
      alert("Проверь поля. Количество должно быть целым числом больше нуля.");
      return;
    }

    if (type === "unique") quantity = 1;

    const button = document.getElementById("saveProduct");
    button.disabled = true;
    button.textContent = "Сохраняем...";

    const newProduct = {
      name, category, buyPrice, sellPrice, quantity, type,
      photo: currentPhoto,
      photoId: editingIndex !== null ? (products[editingIndex].photoId || "") : ""
    };

    try {
      if (currentPhoto.startsWith("data:image/") &&
          (selectedPhotoChanged || !newProduct.photoId)) {
        button.textContent = "Загружаем фото...";
        newProduct.photoId = await uploadPhoto(currentPhoto);
      }

      if (editingIndex !== null) {
        const old = products[editingIndex];

        await tablesDB.updateRow({
          databaseId: DATABASE_ID,
          tableId: TABLE_ID,
          rowId: old.id,
          data: productData(newProduct)
        });

        newProduct.id = old.id;
        if (currentPhoto.startsWith("data:image/")) savePhoto(old.id, currentPhoto);
        products[editingIndex] = newProduct;
      } else {
        const created = await tablesDB.createRow({
          databaseId: DATABASE_ID,
          tableId: TABLE_ID,
          rowId: Appwrite.ID.unique(),
          data: productData(newProduct)
        });

        newProduct.id = created.$id;
        if (currentPhoto.startsWith("data:image/")) savePhoto(created.$id, currentPhoto);
        products.push(newProduct);
      }

      showProducts();
    } catch (error) {
      console.error(error);
      alert("Не удалось сохранить товар: " + error.message);
      button.disabled = false;
      button.textContent = "Повторить сохранение";
    }
  });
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
      <input id="saleQuantity" type="number" min="1" max="${maxQuantity}"
        step="1" value="1" ${isUnique ? "disabled" : ""}>
      <div class="form-actions">
        <button id="confirmSale" class="save-button">Подтвердить продажу</button>
        <button id="cancelSaleForm" class="cancel-button">Отмена</button>
      </div>
    </div>
  `;

  document.getElementById("cancelSaleForm").addEventListener("click", showProducts);

  document.getElementById("confirmSale").addEventListener("click", async () => {
    const quantity = isUnique
      ? 1
      : Number(document.getElementById("saleQuantity").value);

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > Number(product.quantity)) {
      alert("Проверь количество. На складе недостаточно товара.");
      return;
    }

    const button = document.getElementById("confirmSale");
    button.disabled = true;

    const oldQuantity = Number(product.quantity);
    const newQuantity = oldQuantity - quantity;

    const sale = {
      productId: product.id,
      productName: product.name,
      quantity,
      unitPrice: Number(product.sellPrice),
      unitCostAtSale: Number(product.buyPrice),
      total: Number(product.sellPrice) * quantity,
      date: new Date().toISOString(),
      cancelled: false
    };

    try {
      await tablesDB.updateRow({
        databaseId: DATABASE_ID,
        tableId: TABLE_ID,
        rowId: product.id,
        data: productData({ ...product, quantity: newQuantity })
      });

      try {
        await tablesDB.createRow({
          databaseId: DATABASE_ID,
          tableId: TABLE_ID,
          rowId: Appwrite.ID.unique(),
          data: saleData(sale, product.id)
        });
      } catch (error) {
        await tablesDB.updateRow({
          databaseId: DATABASE_ID,
          tableId: TABLE_ID,
          rowId: product.id,
          data: productData({ ...product, quantity: oldQuantity })
        });
        throw error;
      }

      await refreshData();
      showProducts();
      alert("Продажа оформлена!");
    } catch (error) {
      console.error(error);
      alert("Не удалось оформить продажу: " + error.message);
      button.disabled = false;
    }
  });
}

function showSales() {
  updateSummary();

  if (!sales.length) {
    salesList.innerHTML = '<p class="empty-message">Продаж пока нет.</p>';
    return;
  }

  salesList.innerHTML = sales.map((sale, index) => `
    <div class="sale-card ${sale.cancelled ? "cancelled" : ""}">
      <h3>${safeText(sale.productName)}</h3>
      <p>Дата: ${formatDate(sale.date)}</p>
      <p>Количество: ${sale.quantity} шт.</p>
      <p>Цена за единицу: ${money(sale.unitPrice)}</p>
      <p>Себестоимость за единицу: ${money(sale.unitCostAtSale)}</p>
      <p class="sale-total">Сумма: ${money(sale.total)}</p>
      <p class="sale-status">${sale.cancelled ? "Продажа отменена" : "Продажа оформлена"}</p>
      ${!sale.cancelled ? `
        <button class="cancel-sale-button"
          data-action="cancel-sale" data-index="${index}">
          Отменить продажу
        </button>
      ` : ""}
    </div>
  `).join("");
}

async function cancelSale(index) {
  const sale = sales[index];

  if (!sale || sale.cancelled) return;

  if (!confirm("Отменить продажу и вернуть товар на склад?")) return;

  const product = products.find(item => item.id === sale.productId);

  if (!product) {
    alert("Не найден исходный товар. Восстановить остаток автоматически не удалось.");
    return;
  }

  const oldQuantity = Number(product.quantity);
  const newQuantity = oldQuantity + Number(sale.quantity);

  try {
    await tablesDB.updateRow({
      databaseId: DATABASE_ID,
      tableId: TABLE_ID,
      rowId: product.id,
      data: productData({ ...product, quantity: newQuantity })
    });

    try {
      await tablesDB.updateRow({
        databaseId: DATABASE_ID,
        tableId: TABLE_ID,
        rowId: sale.id,
        data: saleData({
          ...sale,
          cancelled: true
        }, product.id)
      });
    } catch (error) {
      await tablesDB.updateRow({
        databaseId: DATABASE_ID,
        tableId: TABLE_ID,
        rowId: product.id,
        data: productData({ ...product, quantity: oldQuantity })
      });
      throw error;
    }

    await refreshData();
    showSales();
  } catch (error) {
    console.error(error);
    alert("Не удалось отменить продажу: " + error.message);
  }
}

async function deleteProduct(index) {
  const product = products[index];

  const hasActiveSales = sales.some(sale =>
    sale.productId === product.id && !sale.cancelled
  );

  if (hasActiveSales) {
    alert("Сначала отмени связанные продажи. После этого товар можно удалить.");
    return;
  }

  if (!confirm("Точно удалить этот товар?")) return;

  try {
    await tablesDB.deleteRow({
      databaseId: DATABASE_ID,
      tableId: TABLE_ID,
      rowId: product.id
    });

    products.splice(index, 1);
    showProducts();
  } catch (error) {
    alert("Не удалось удалить товар: " + error.message);
  }
}

async function refreshData() {
  const rows = await listAllRows();

  products = rows
    .filter(row => !isSaleRow(row))
    .map(mapProduct);

  sales = rows
    .filter(isSaleRow)
    .map(mapSale)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  updateSummary();
}

addButton.addEventListener("click", () => showForm());
searchInput.addEventListener("input", showProducts);

productList.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const index = Number(button.dataset.index);
  if (!Number.isInteger(index) || !products[index]) return;

  if (button.dataset.action === "edit") showForm(index);
  if (button.dataset.action === "sell") showSaleForm(index);
  if (button.dataset.action === "delete") deleteProduct(index);
});

salesList.addEventListener("click", event => {
  const button = event.target.closest("button[data-action='cancel-sale']");
  if (!button) return;

  const index = Number(button.dataset.index);
  if (Number.isInteger(index) && sales[index]) cancelSale(index);
});

productsTab.addEventListener("click", () => {
  productsSection.hidden = false;
  salesSection.hidden = true;
  productsTab.classList.add("active");
  salesTab.classList.remove("active");
  showProducts();
});

salesTab.addEventListener("click", () => {
  productsSection.hidden = true;
  salesSection.hidden = false;
  salesTab.classList.add("active");
  productsTab.classList.remove("active");
  showSales();
});

async function startWorkshop() {
  try {
    await account.get();

    loading = true;
    productList.innerHTML = '<p class="empty-message">Загружаем товары...</p>';

    let rows = await listAllRows();

    await migrateCachedPhotos(rows);

    await refreshData();

    loading = false;
    showProducts();

    // Убираем диагностическое сообщение о входе из appwrite.js.
    document.querySelectorAll("div").forEach(element => {
      const style = element.style;
      if (
        style.position === "fixed" &&
        style.zIndex === "99999" &&
        element.textContent.includes("Успешный вход!")
      ) {
        element.remove();
      }
    });

  } catch (error) {
    loading = false;
    console.error("Ошибка запуска мастерской:", error);
    productList.innerHTML =
      '<p class="empty-message">Не удалось загрузить данные из облака: ' +
      safeText(error.message) + '</p>';
  }
}

startWorkshop();
