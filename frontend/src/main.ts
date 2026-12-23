import { createPinia } from "pinia";
import { createApp } from "vue";
import { registerUnauthorizedHandler } from "@/api/client";
import App from "@/App.vue";
import { router } from "@/router";
import { useAuthStore } from "@/stores/auth";
import "@/style.css";

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.use(router);

registerUnauthorizedHandler(() => {
  const auth = useAuthStore(pinia);
  auth.forceLogout();
  if (router.currentRoute.value.name !== "login") {
    void router.push({ name: "login" });
  }
});

app.mount("#app");
