<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">
          {{ which === 'fuel' ? 'Fuel Dashboard' : which === 'daily' ? 'Daily Plan vs Actual' : which === 'blast' ? 'Blast Volume Plan vs Actual' : 'Down Time Report' }}
        </h1>
        <p class="page-sub">
          {{
            which === 'fuel'
              ? 'Fuel consumption by rig and shift for the current week.'
              : which === 'daily'
              ? 'Planned daily targets vs actual drilling and blast volume for the week.'
              : which === 'blast'
              ? 'แผนเทียบผลจริงปริมาณระเบิด (bcm) รายเดือน'
              : 'สรุปข้อมูลเวลาหยุดทำงาน'
          }}
        </p>
      </div>
      <div class="seg">
        <button type="button" :data-active="which === 'daily' ? 'true' : undefined" @click="setWhich('daily')">Daily Plan</button>
        <button type="button" :data-active="which === 'blast' ? 'true' : undefined" @click="setWhich('blast')">Blast</button>
        <button type="button" :data-active="which === 'fuel' ? 'true' : undefined" @click="setWhich('fuel')">Fuel</button>
        <button type="button" :data-active="which === 'dt' ? 'true' : undefined" @click="setWhich('dt')">DT Report</button>
      </div>
    </div>
    <FuelDashboard v-if="which === 'fuel'" key="fuel" :week="week" />
    <DailyPlanDashboard v-else-if="which === 'daily'" key="daily" :week="week" />
    <BlastDashboard v-else-if="which === 'blast'" key="blast" :week="week" />
    <DownTimeReport v-else-if="which === 'dt'" key="dt" :week="week" />
  </div>
</template>

<script setup>
import FuelDashboard from '../components/dashboard/FuelDashboard.vue';
import DailyPlanDashboard from '../components/dashboard/DailyPlanDashboard.vue';
import BlastDashboard from '../components/dashboard/BlastDashboard.vue';
import DownTimeReport from './DownTimeReportPage.vue';

const props = defineProps({
  which: { type: String, default: 'daily' },
  week: { type: Object, required: true },
});

const emit = defineEmits(['update:which']);

function setWhich(v) {
  emit('update:which', v);
}
</script>
