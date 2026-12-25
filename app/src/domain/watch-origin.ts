// O app que gravou um dado no Health Connect, pelo nome que a pessoa conhece.
const ORIGIN: Record<string, string> = {
  'com.mi.health': 'Mi Fitness', 'com.xiaomi.wearable': 'Mi Fitness', 'com.xiaomi.hm.health': 'Zepp Life',
  'com.sec.android.app.shealth': 'Samsung Health', 'com.google.android.apps.fitness': 'Google Fit',
  'com.huami.watch.hmwatchmanager': 'Zepp', 'com.treinopersonalizado.app': 'este app', 'com.treinopersonalizado.app.novo': 'este app'
};

// os passos que o próprio celular conta chegam com um pacote longo (com.android.healthconnect.phone.…)
export const originName = (p: string) => ORIGIN[p] ?? (p.startsWith('com.android.healthconnect') ? 'o próprio celular' : p);
