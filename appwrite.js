
(() => {
  if (!window.Appwrite) {
    console.error("Appwrite SDK не загрузился.");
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

  console.log("Настройки Appwrite загружены.");
})();
