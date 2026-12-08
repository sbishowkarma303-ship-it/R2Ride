(function () {
  "use strict";
  function togglePassword(button) {
    var inputId = {
      pLoginShowPassword: "pPassword",
      pRegisterShowPassword: "pRegPassword",
      dLoginShowPassword: "dPassword",
      dRegisterShowPassword: "dRegPassword",
      dConfirmShowPassword: "dConfirmPassword"
    }[button.id];
    if (!inputId) return;
    var field = document.getElementById(inputId);
    if (!field) return;
    var reveal = field.getAttribute("type") === "password";
    field.setAttribute("type", reveal ? "text" : "password");
    button.textContent = reveal ? "🙈 Hide" : "👁 Show";
    button.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
  }
  document.addEventListener("click", function (event) {
    var button = event.target.closest ? event.target.closest("#pLoginShowPassword,#pRegisterShowPassword,#dLoginShowPassword,#dRegisterShowPassword,#dConfirmShowPassword") : null;
    if (!button) return;
    event.preventDefault();
    togglePassword(button);
  }, true);
})();