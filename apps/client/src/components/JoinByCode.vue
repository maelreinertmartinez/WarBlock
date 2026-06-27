<template>
  <div class="code-section">
    <p class="section-label">Rejoindre par code</p>
    <div class="code-row">
      <input
        v-model="codeInput"
        class="code-input"
        placeholder="CODE"
        maxlength="6"
        @keydown.enter="submit"
      />
      <button class="btn-join" :disabled="!codeInput.trim()" @click="submit">Rejoindre</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const emit = defineEmits<{ join: [code: string] }>()
const codeInput = ref('')

function submit() {
  const code = codeInput.value.trim().toUpperCase()
  if (!code) return
  emit('join', code)
  codeInput.value = ''
}
</script>

<style scoped>
.code-section { width: 100%; display: flex; flex-direction: column; }

.section-label {
  font-size: 0.75rem; color: #484f58;
  text-transform: uppercase; letter-spacing: 0.8px; margin: 0 0 6px;
}

.code-row { display: flex; gap: 8px; width: 100%; }

.code-input {
  flex: 1; padding: 10px 14px; background: #161b22;
  border: 1px solid #30363d; border-radius: 6px;
  color: #4cc9f0; font-family: monospace; font-size: 1rem;
  letter-spacing: 3px; text-transform: uppercase; outline: none;
}
.code-input:focus { border-color: #388bfd; }

.btn-join {
  padding: 6px 16px; background: #238636; color: #fff;
  border: none; border-radius: 4px; font-size: 0.85rem; cursor: pointer;
}
.btn-join:hover:not(:disabled) { background: #2ea043; }
.btn-join:disabled { opacity: 0.4; cursor: default; }
</style>
