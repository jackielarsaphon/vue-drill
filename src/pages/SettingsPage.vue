<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">Setting</h1>
        <p class="page-sub">Drill rigs, operators and the codes used for down time.</p>
      </div>
      <div class="seg">
        <button
          v-for="t in TABS"
          :key="t.id"
          type="button"
          :data-active="tab === t.id ? 'true' : undefined"
          @click="openTab(t.id)"
        >
          {{ t.label }}
        </button>
      </div>
    </div>

    <div class="settings-body">
      <RigView v-if="tab === 'rigs'" key="rigs" />
      <OperatorView v-else-if="tab === 'operators'" key="operators" />
      <ReasonCodeView v-else key="reason-codes" />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import RigView from './RigPage.vue';
import OperatorView from './OperatorPage.vue';
import ReasonCodeView from './ReasonCodePage.vue';

// Rigs, Operators and Reason Codes used to be three menu items; they are tabs here.
// The tab is in the URL (?tab=…), so the old /rigs, /operators and /reason-codes links
// (redirects in the router) and a page refresh open the same tab.
const TABS = [
  { id: 'rigs', label: 'Rigs' },
  { id: 'operators', label: 'Operators' },
  { id: 'reason-codes', label: 'Reason Codes' },
];

const route = useRoute();
const router = useRouter();
const tab = computed(() => (TABS.some((t) => t.id === route.query.tab) ? route.query.tab : 'rigs'));

function openTab(id) {
  if (id !== tab.value) router.replace({ query: { ...route.query, tab: id } });
}
</script>

<style scoped>
/* Each tab is a whole page of its own: drop its outer padding and width so it sits
   inside this one, and show its title as a section heading. */
.settings-body :deep(.page) {
  padding: 0;
  max-width: none;
  margin: 0;
}
.settings-body :deep(.page-title) {
  font-size: 18px;
}
</style>
