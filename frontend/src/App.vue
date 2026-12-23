<script setup lang="ts">
import { RouterView } from "vue-router";
import ConfirmDialog from "@/components/ConfirmDialog.vue";
import CustomCursor from "@/components/CustomCursor.vue";
import ParticleBackground from "@/components/ParticleBackground.vue";
import ToastContainer from "@/components/ToastContainer.vue";
</script>

<template>
  <ParticleBackground />
  <div class="relative z-10 min-h-screen">
    <RouterView v-slot="{ Component }">
      <Transition name="page-slide" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>
  </div>
  <ToastContainer />
  <ConfirmDialog />
  <CustomCursor />
</template>
