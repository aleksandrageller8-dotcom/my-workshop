
(() => {
  const status = document.createElement("div");

  status.style.cssText = `
    position: fixed;
    bottom: 10px;
    left: 10px;
    right: 10px;
    padding: 12px;
    background: #eeeeea;
    color: #333;
    border-radius: 10px;
    z-index: 9999;
    font-size: 14px;
  `;

  status.textContent = "Проверяем соединение с Appwrite...";
  document.body.appendChild(status);

  if (!window.Appwrite) {
    status.textContent = "Ошибка: библиотека Appwrite не загрузилась.";
    return;
  }

  const client = new Appwrite.Client();

  client
    .setEndpoint("https://fra.cloud.appwrite.io/v1")
    .setProject("6b1fa32c00114c60bb88");

  const account = new Appwrite.Account(client);
  const tablesDB = new Appwrite.TablesDB(client);

  window.workshopAppwrite = {
    client,
    account,
    tablesDB,
    DATABASE_ID: "6b1fa7270028766be96f",
    TABLE_ID: "6b1fa78a00100564315f"
  };

  tablesDB.listRows({
    databaseId: "6b1fa7270028766be96f",
    tableId: "6b1fa78a00100564315f"
  })
  .then(result => {
    status.textContent =
      "Соединение с Appwrite успешно! Записей: " + result.rows.length;
  })
  .catch(error => {
    console.error("Ошибка Appwrite:", error);
    status.textContent =
      "Ошибка подключения: " + (error.message || "Неизвестная ошибка");
  });
})();
