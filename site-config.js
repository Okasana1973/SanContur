/* Настройки владельца. Секретные ключи и токены сюда не добавлять. */
window.SANKONTUR_CONFIG = Object.freeze({
  phone: "",
  phoneDisplay: "",
  email: "",
  legalName: "",
  inn: "",
  registrationNumber: "",
  legalAddress: "",
  /* Добавлять только реальные отзывы с разрешением клиентов:
     { author: "имя для публикации", city: "город", text: "текст отзыва" } */
  reviews: [],
  /* HTTPS-адрес обработчика: POST JSON → { "ok": true }.
     Заполняется после выбора способа получения и хранения заявок. */
  inquiryEndpoint: ""
});
