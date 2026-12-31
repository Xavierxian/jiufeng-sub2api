<template>
  <DashboardOverview />
</template>

<script setup lang="ts">
import DashboardOverview from './DashboardOverview.vue'
import { redirectLegacyGroups } from '../navigation'

defineOptions({
  beforeRouteEnter: redirectLegacyGroups,
  beforeRouteUpdate: redirectLegacyGroups,
})
</script>
