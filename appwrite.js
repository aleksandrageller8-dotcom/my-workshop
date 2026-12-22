        
(() => {
  const status = document.createElement("div");

  status.style.cssText = `
    position: fixed;
    inset: 20px 12px auto;
    padding: 18px;
    background: white;
    color: #333;
    border: 1px solid #ddd;
    border-radius: 12px;
    z-index: 99999;
    font: 15px Arial;
    box-shadow: 0 2px 12px #0002;
  `;

  document.body.appendChild(status);

  if (!window.Appwrite) {
    status.textContent = "Ошибка: Appwrite SDK не загрузился.";
    return;
  }

  const client = new Appwrite.Client();

  client
    .setEndpoint("https://fra.cloud.appwrite.io/v1")
    .setProject("6b1fa32c00114c60bb88");

  const account = new Appwrite.Account(client);
  const tablesDB = new Appwrite.TablesDB(client);
  const storage = new Appwrite.Storage(client);

  const DATABASE_ID = "6b1fa7270028766be96f";
  const TABLE_ID = "6b1fa78a00100564315f";
  const BUCKET_ID = "product-photos";

  window.workshopAppwrite = {
    client,
    account,
    tablesDB,
    storage,
    DATABASE_ID,
    TABLE_ID,
    BUCKET_ID
  };

  function showLogin() {
    status.innerHTML = `
      <h3>Вход в «Мою мастерскую»</h3>
      <form id="workshopLogin">
        <p>Email</p>
        <input id="workshopEmail" type="email"
          required autocomplete="username"
          style="width:100%;padding:10px;box-sizing:border-box">
        <p>Пароль</p>
        <input id="workshopPassword" type="password"
          required autocomplete="current-password"
          style="width:100%;padding:10px;box-sizing:border-box">
        <button type="submit"
          style="margin-top:14px;padding:12px;width:100%">
          Войти
        </button>
      </form>
      <p id="loginMessage"></p>
    `;

    document.getElementById("workshopLogin")
      .addEventListener("submit", async event => {
        event.preventDefault();

        const email = document.getElementById("workshopEmail").value;
        const password = document.getElementById("workshopPassword").value;
        const message = document.getElementById("loginMessage");

        message.textContent = "Выполняется вход...";

        try {
          await account.createEmailPasswordSession({
            email,
            password
          });

          await checkAccess();
          window.location.reload();
        } catch (error) {
          message.textContent = "Ошибка входа: " + error.message;
        }
      });
  }

  async function checkAccess() {
    let user;

    try {
      user = await account.get();
    } catch (error) {
      showLogin();
      return;
    }

    status.textContent = "Вход выполнен. Проверяем доступ...";

    try {
      const result = await tablesDB.listRows({
        databaseId: DATABASE_ID,
        tableId: TABLE_ID
      });

      status.textContent =
        "Успешный вход! Пользователь: " +
        user.email +
        ". Записей в таблице: " +
        result.rows.length;
    } catch (error) {
      status.textContent =
        "Ошибка доступа к товарам: " + error.message;
    }
  }

  checkAccess();
})();
 
