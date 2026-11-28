// Shared application context, filled in by app.js at start-up.
export const ctx = {
  store: null,
  files: null,
  ui: { view: 'semana', date: '', listScope: 'day', showOff: false, query: '', sidebar: true },
  render: () => {},
  go: () => {},
};

export const VIEW_SCOPE = { dia: 'day', semana: 'week', mes: 'month' };
export const SCOPE_VIEW = { day: 'dia', week: 'semana', month: 'mes' };
export const SCOPE_LABEL = { day: 'Dia', week: 'Semana', month: 'Mês' };
