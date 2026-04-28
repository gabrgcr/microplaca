/**
 * @typedef {Object} Category
 * @property {string} id
 * @property {string} name
 * @property {string} color
 * @property {string} pattern
 */

/**
 *
 * @type {{ theme: string, categories: Category[], wells: Object<string, Object> }}
 */
const state = {
  theme: 'light',
  highContrast: false,
  wells: {},
  selectedWells: new Set(),
  activeCategory: null,
  history: [],
  historyIndex: -1,
  categories: [
    { id: 'sample', name: 'Amostra', color: '#4CAF50', darkThemeColor: '#66BB6A', pattern: 'S' },
    { id: 'control', name: 'Controle', color: '#2196F3', darkThemeColor: '#42A5F5', pattern: 'C' },
    { id: 'blank', name: 'Branco', color: '#FF9800', darkThemeColor: '#FFB74D', pattern: 'B' },
    { id: 'empty', name: 'Vazio', color: '#9E9E9E', darkThemeColor: '#BDBDBD', pattern: 'V' }
  ],
  plateName: '',
  plateDate: '',
  researcher: ''
};

// Initialize
function init() {
  const savedTheme = getStorageState('theme');
  if (savedTheme) {
    state.theme = savedTheme;
    document.documentElement.setAttribute('data-theme', savedTheme);
  }
  
  const savedWells = getStorageState('wells');
  if (savedWells) {
    state.wells = savedWells;
  }
  
  const savedPlateData = getStorageState('plateData');
  if (savedPlateData) {
    state.plateName = savedPlateData.name || '';
    state.plateDate = savedPlateData.date || '';
    state.researcher = savedPlateData.researcher || '';
    document.getElementById('plate-name').value = state.plateName;
    document.getElementById('plate-date').value = state.plateDate;
    document.getElementById('researcher').value = state.researcher;
  }
  
  const savedCategories = getStorageState('categories');
  if (savedCategories && savedCategories.length > 0) {
    state.categories = savedCategories;
  }
  
  renderGrid();
  renderCategories();
  renderLegend();
  renderStats();
  setupEventListeners();
  setupKeyboardNavigation();
  
  if (!state.plateDate) {
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('plate-date').value = today;
  }
  
  saveHistory();
}

/**
 * Helper to get state from local storage
 * @param key
 * @returns {any|null}
 */
function getStorageState(key) {
  try {
    const item = localStorage.getItem(`microplate_v2_${key}`);
    return item ? JSON.parse(item) : null;
  } catch (e) {
    console.error('Error reading from localStorage', e);
    return null;
  }
}

function setState(key, value) {
  try {
    localStorage.setItem(`microplate_v2_${key}`, JSON.stringify(value));
  } catch (e) {
    console.error('Error writing to localStorage', e);
  }
}

// Category Management
function addCategory(name, color, pattern) {
  const id = name.toLowerCase().replace(/\s+/g, '_') + '_' + Date.now();
  const darkColor = adjustColorBrightness(color, -20); // Simple darken for dark mode
  
  const newCategory = {
    id,
    name,
    color,
    darkThemeColor: darkColor,
    pattern: pattern || name.charAt(0).toUpperCase()
  };
  
  state.categories.push(newCategory);
  saveCategories();
  renderCategories();
  renderLegend();
  saveHistory();
  showToast(`Categoria "${name}" adicionada`, 'success');
}

function deleteCategory(categoryId) {
  if (categoryId === 'empty') return; // Cannot delete default empty
  
  if (confirm('Excluir esta categoria? Poços com esta categoria ficarão "Vazios".')) {
    // Reset wells using this category
    Object.keys(state.wells).forEach(wellId => {
      if (state.wells[wellId].category === categoryId) {
        delete state.wells[wellId]; // Or set to 'empty' if explicit
      }
    });
    
    state.categories = state.categories.filter(c => c.id !== categoryId);
    saveCategories();
    saveWells();
    renderGrid();
    renderCategories();
    renderLegend();
    renderStats();
    saveHistory();
    showToast('Categoria removida', 'info');
  }
}

function editCategoryName(categoryId, nameElement) {
  const currentName = nameElement.textContent;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'form-control';
  input.value = currentName;
  input.style.width = '100%';
  input.style.padding = '2px 5px';
  input.style.height = 'auto';
  input.style.margin = '0';

  const saveEdit = () => {
    const newName = input.value.trim();
    if (newName && newName !== currentName) {
      const category = state.categories.find(c => c.id === categoryId);
      if (category) {
        category.name = newName;
        saveCategories();
        renderGrid();
        renderCategories();
        renderLegend();
        renderStats();
        saveHistory();
        showToast(`Categoria renomeada para "${newName}"`, 'success');
      }
    } else {
      renderCategories();
    }
  };

  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveEdit();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      renderCategories();
    }
  };

  input.onblur = saveEdit;
  input.onclick = (e) => e.stopPropagation();
  input.onmousedown = (e) => e.stopPropagation();
  input.ondblclick = (e) => e.stopPropagation();

  nameElement.replaceWith(input);
  input.focus();
  input.select();
}

function saveCategories() {
  setState('categories', state.categories);
}

// Helper to darken color for dark mode (simple implementation)
function adjustColorBrightness(hex, percent) {
    // strip the leading # if it's there
    hex = hex.replace(/^\s*#|\s*$/g, '');

    // convert 3 char codes --> 6, e.g. `E0F` --> `EE00FF`
    if (hex.length === 3) {
        hex = hex.replace(/(.)/g, '$1$1');
    }

    let r = parseInt(hex.substr(0, 2), 16),
        g = parseInt(hex.substr(2, 2), 16),
        b = parseInt(hex.substr(4, 2), 16);

    return '#' +
       ((0|(1<<8) + r + (256 - r) * percent / 100).toString(16)).substr(1) +
       ((0|(1<<8) + g + (256 - g) * percent / 100).toString(16)).substr(1) +
       ((0|(1<<8) + b + (256 - b) * percent / 100).toString(16)).substr(1);
}

// Update Empty State visibility
function updateEmptyState() {
  const emptyState = document.getElementById('empty-state');
  const hasWells = Object.keys(state.wells).length > 0;
  emptyState.classList.toggle('visible', !hasWells);
}

// Render Grid
function renderGrid() {
  const grid = document.getElementById('plate-grid');
  grid.innerHTML = '';
  
  // Empty top-left cell
  const emptyCell = document.createElement('div');
  grid.appendChild(emptyCell);
  
  // Column headers (1-12)
  for (let col = 1; col <= 12; col++) {
    const header = document.createElement('div');
    header.className = 'grid-header clickable'; // Add class for cursor pointer if needed in CSS
    header.textContent = col;
    header.setAttribute('aria-label', `Selecionar Coluna ${col}`);
    header.onclick = (e) => selectCol(col, e); // Direct selection
    header.style.cursor = 'pointer'; // Inline style for immediate feedback
    grid.appendChild(header);
  }
  
  // Rows
  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  rows.forEach(row => {
    // Row header
    const rowHeader = document.createElement('div');
    rowHeader.className = 'grid-header clickable';
    rowHeader.textContent = row;
    rowHeader.setAttribute('aria-label', `Selecionar Linha ${row}`);
    rowHeader.onclick = (e) => selectRow(row, e); // Direct selection
    rowHeader.style.cursor = 'pointer';
    grid.appendChild(rowHeader);
    
    // Wells
    for (let col = 1; col <= 12; col++) {
      const wellId = `${row}${col}`;
      const well = createWell(wellId);
      grid.appendChild(well);
    }
  });
  updateEmptyState();
}

/**
 * Cria o elemento DOM de um poço (well) com seus event listeners e estilos.
 *
 * @param {string} id - O identificador do poço (ex: "A1", "B12").
 * @returns {HTMLDivElement} O elemento DOM configurado.
 */
function createWell(id) {
  const well = document.createElement('div');
  well.className = 'well';
  well.id = `well-${id}`;
  well.setAttribute('role', 'gridcell');
  well.setAttribute('tabindex', '0');
  well.dataset.wellId = id;
  
  const wellData = state.wells[id];
  if (wellData) {
    const category = state.categories.find(c => c.id === wellData.category);
    if (category) {
      const color = state.theme === 'dark' ? category.darkThemeColor : category.color;
      well.style.backgroundColor = color;
      well.textContent = category.pattern;
      well.setAttribute('aria-label', `Poço ${id}, ${category.name}${wellData.annotation ? ', com anotação' : ''}`);
      
      if (wellData.annotation) {
        well.classList.add('has-annotation');
      }
    }
  } else {
    well.setAttribute('aria-label', `Poço ${id}, vazio`);
  }
  
  // Event listeners
  well.addEventListener('click', (e) => handleWellClick(id, e));
  well.addEventListener('mouseenter', (e) => showTooltip(id, e));
  well.addEventListener('mouseleave', hideTooltip);
  
  return well;
}

// Handle Well Click
function handleWellClick(wellId, event) {
  if (event.shiftKey || event.ctrlKey || event.metaKey) {
    if (state.selectedWells.has(wellId)) {
      state.selectedWells.delete(wellId);
    } else {
      state.selectedWells.add(wellId);
    }
    updateSelectionUI();
  } else {
    state.selectedWells.clear();
    state.selectedWells.add(wellId);
    updateSelectionUI();
  }
}
// Update Selection UI
function updateSelectionUI() {
  // Update well visual state
  document.querySelectorAll('.well').forEach(well => {
    const wellId = well.dataset.wellId;
    if (state.selectedWells.has(wellId)) {
      well.classList.add('selected');
    } else {
      well.classList.remove('selected');
    }
  });
  
  // Update selection toolbar
  const toolbar = document.getElementById('selection-toolbar');
  const count = state.selectedWells.size;
  
  if (count > 0) {
    toolbar.classList.add('visible');
    document.getElementById('selection-count').textContent = `${count} poço${count !== 1 ? 's' : ''} selecionado${count !== 1 ? 's' : ''}`;
    document.getElementById('selection-count').setAttribute('aria-live', 'polite');
    document.getElementById('toast-container').classList.add('toast-container--lifted');
  } else {
    toolbar.classList.remove('visible');
    document.getElementById('toast-container').classList.remove('toast-container--lifted');
  }
}

// Render Categories
function renderCategories() {
  const list = document.getElementById('category-list');
  list.innerHTML = '';
  
  // "Add New" Button
  const addItem = document.createElement('div');
  addItem.className = 'category-item add-category-item';
  addItem.onclick = promptAddCategory;
  addItem.innerHTML = `
    <div class="category-info">
      <div class="category-color" style="background-color: transparent; border: 1px dashed currentColor; display:flex; align-items:center; justify-content:center;">+</div>
      <span class="category-name">Nova Categoria</span>
    </div>
  `;
  list.appendChild(addItem);

  state.categories.forEach(category => {
    const count = Object.values(state.wells).filter(w => w.category === category.id).length;
    
    const item = document.createElement('div');
    item.className = 'category-item';
    if (state.activeCategory === category.id) {
        item.classList.add('active');
    }
    item.setAttribute('role', 'listitem');
    
    // Check if it's one of the default/system categories that shouldn't be deleted easily (optional logic)
    // For now, allow deleting anything except 'empty' (logic in deleteCategory)
    
    const leftPart = document.createElement('div');
    leftPart.className = 'category-left-part'; // Wrapper for click-to-select
    leftPart.style.display = 'flex';
    leftPart.style.alignItems = 'center';
    leftPart.style.flex = '1';
    leftPart.onclick = () => selectCategory(category.id);
    
    const info = document.createElement('div');
    info.className = 'category-info';
    
    const colorBox = document.createElement('div');
    colorBox.className = 'category-color';
    const color = state.theme === 'dark' ? category.darkThemeColor : category.color;
    colorBox.style.backgroundColor = color;
    colorBox.textContent = category.pattern;
    
    const name = document.createElement('span');
    name.className = 'category-name';
    name.textContent = category.name;
    
    if (category.id !== 'empty' && category.id !== 'sample' && category.id !== 'control' && category.id !== 'blank') {
      name.ondblclick = (e) => {
        e.stopPropagation();
        editCategoryName(category.id, name);
      };
      name.title = "Clique duas vezes para renomear";
      name.style.cursor = "pointer";
    }
    
    info.appendChild(colorBox);
    info.appendChild(name);
    leftPart.appendChild(info);
    
    const rightPart = document.createElement('div');
    rightPart.className = 'category-right-part';
    rightPart.style.display = 'flex';
    rightPart.style.alignItems = 'center';
    rightPart.style.gap = '8px';

    const badge = document.createElement('span');
    badge.className = 'category-count';
    badge.textContent = count;
    rightPart.appendChild(badge);
    
    // Delete button for non-default categories (or all non-empty for flexibility)
    if (category.id !== 'empty' && category.id !== 'sample' && category.id !== 'control' && category.id !== 'blank') {
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'btn-icon-sm';
        deleteBtn.innerHTML = '×';
        deleteBtn.onclick = (e) => {
            e.stopPropagation();
            deleteCategory(category.id);
        };
        rightPart.appendChild(deleteBtn);
    }
    
    item.appendChild(leftPart);
    item.appendChild(rightPart);
    list.appendChild(item);
  });
  
  // Update apply category dropdown
  const select = document.getElementById('apply-category');
  select.innerHTML = '<option value="">Aplicar Categoria...</option>';
  state.categories.forEach(category => {
    const option = document.createElement('option');
    option.value = category.id;
    option.textContent = category.name;
    select.appendChild(option);
  });
}

function promptAddCategory() {
  const list = document.getElementById('category-list');
  
  const addItem = document.createElement('div');
  addItem.className = 'category-item';
  addItem.innerHTML = `
    <div class="category-info">
      <input type="color" class="category-color" id='new-category-color' value="#000000"/>
      <input type="text" class="form-control" id="new-category-name" placeholder="Novo"/>
    </div>
  `
  list.getElementsByClassName('add-category-item')[0].replaceWith(addItem)
  let color;
  
  const colorPicker = document.getElementById('new-category-color');
  colorPicker.addEventListener('change', () => {
    color = colorPicker.value;
  })
  
  const colors = ['#E91E63', '#9C27B0', '#673AB7', '#3F51B5', '#00BCD4', '#009688', '#8BC34A', '#CDDC39', '#FFEB3B', '#FFC107', '#FF5722', '#795548'];
  color = colors[Math.floor(Math.random() * colors.length)];
  colorPicker.value = color;
  
  addItem.addEventListener('focusout', () => {
    const categoryName = document.getElementById('new-category-name').value
    if (!categoryName) return;
    let pattern = categoryName.substring(0, 2).toUpperCase();
    
    const patterns = state.categories.map(c => c.pattern);
    let suffix = 2;
    while (patterns.includes(pattern)) {
      pattern = categoryName.substring(0, 2).toUpperCase() + suffix;
      suffix++;
    }
    addCategory(categoryName, color, pattern);
  });
}

// Select Category
function selectCategory(categoryId) {
  if (state.selectedWells.size > 0) {
    applyCategory(categoryId);
  } else {
    if (state.activeCategory !== categoryId) {
      state.activeCategory = categoryId;
      renderCategories(); // Re-render to show selection
    }
  }
}

function applyCategory(categoryId) {
  if (state.selectedWells.size === 0) return;
  
  state.selectedWells.forEach(wellId => {
    if (!state.wells[wellId]) {
      state.wells[wellId] = {};
    }
    state.wells[wellId].category = categoryId;
  });
  
  saveWells();
  renderGrid();
  renderCategories();
  renderStats();
  updateSelectionUI();
  saveHistory();
  
  showToast('Categoria aplicada com sucesso', 'success');
}

// Render Legend
function renderLegend() {
  const legend = document.getElementById('legend');
  legend.innerHTML = '';
  
  state.categories.forEach(category => {
    const item = document.createElement('div');
    item.className = 'legend-item';
    
    const colorBox = document.createElement('div');
    colorBox.className = 'legend-color';
    const color = state.theme === 'dark' ? category.darkThemeColor : category.color;
    colorBox.style.backgroundColor = color;
    colorBox.textContent = category.pattern;
    
    const label = document.createElement('span');
    label.className = 'legend-label';
    label.textContent = category.name;
    
    item.appendChild(colorBox);
    item.appendChild(label);
    legend.appendChild(item);
  });
}

// Render Statistics
let plateChart = null;

function renderStats() {
  const totalWells = 96;
  const filledWells = Object.keys(state.wells).length;
  const emptyWells = totalWells - filledWells;
  
  document.getElementById('stat-total').textContent = totalWells;
  document.getElementById('stat-filled').textContent = filledWells;
  document.getElementById('stat-empty').textContent = emptyWells;
  
  // Category stats and Chart Data
  const categoryStats = document.getElementById('category-stats');
  categoryStats.innerHTML = '';
  
  const chartLabels = [];
  const chartData = [];
  const chartColors = [];
  
  state.categories.forEach(category => {
    const count = Object.values(state.wells).filter(w => w.category === category.id).length;
    if (count > 0) {
      const stat = document.createElement('div');
      stat.className = 'stat-item';
      
      const label = document.createElement('span');
      label.className = 'stat-label';
      label.textContent = category.name + ':';
      
      const value = document.createElement('span');
      value.className = 'stat-value';
      value.textContent = count;
      
      stat.appendChild(label);
      stat.appendChild(value);
      categoryStats.appendChild(stat);
      
      // Chart Data
      chartLabels.push(category.name);
      chartData.push(count);
      chartColors.push(state.theme === 'dark' ? category.darkThemeColor : category.color);
    }
  });

  // Empty wells for chart
  if (emptyWells > 0) {
      chartLabels.push('Vazio');
      chartData.push(emptyWells);
      chartColors.push(state.theme === 'dark' ? '#333' : '#f0f0f0');
  }
  
  renderChart(chartLabels, chartData, chartColors);
  updateEmptyState();
}

function renderChart(labels, data, colors) {
    const ctx = document.getElementById('plate-chart')?.getContext('2d');
    if (!ctx) return;
    
    if (plateChart) {
        plateChart.destroy();
    }
    
    // Check if Chart is loaded (CDN)
    if (typeof Chart === 'undefined') return;

    plateChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: colors,
                borderWidth: 1,
                borderColor: state.theme === 'dark' ? '#1a1a1a' : '#ffffff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false // Hide legend to save space, we have the list above
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return ` ${context.label}: ${context.raw} poços`;
                        }
                    }
                }
            },
            cutout: '60%'
        }
    });
}

// Advanced Selection Functions
function selectRow(rowLetter, event) {
    if (!['A','B','C','D','E','F','G','H'].includes(rowLetter)) return;
    
    const addToSelection = event && (event.ctrlKey || event.metaKey);
    if (!addToSelection) state.selectedWells.clear();
    
    for (let c = 1; c <= 12; c++) {
        state.selectedWells.add(`${rowLetter}${c}`);
    }
    updateSelectionUI();
    showToast(`Linha ${rowLetter} selecionada`, 'info');
}

function selectCol(colNumber, event) {
    if (isNaN(colNumber) || colNumber < 1 || colNumber > 12) return;
    
    const addToSelection = event && (event.ctrlKey || event.metaKey);
    if (!addToSelection) state.selectedWells.clear();
    
    const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    rows.forEach(r => {
        state.selectedWells.add(`${r}${colNumber}`);
    });
    updateSelectionUI();
    showToast(`Coluna ${colNumber} selecionada`, 'info');
}

// Tooltip
let tooltipTimeout;
let tooltipElement;

function showTooltip(wellId, event) {
  tooltipTimeout = setTimeout(() => {
    const wellData = state.wells[wellId];
    if (!wellData) return;
    
    const category = state.categories.find(c => c.id === wellData.category);
    if (!category) return;
    
    if (!tooltipElement) {
      tooltipElement = document.createElement('div');
      tooltipElement.className = 'tooltip';
      document.body.appendChild(tooltipElement);
    }
    
    let content = `Poço: ${wellId} | Categoria: ${category.name}`;
    if (wellData.annotation) {
      content += ` | Nota: ${wellData.annotation}`;
    }
    
    tooltipElement.textContent = content;
    tooltipElement.classList.add('visible');
    
    // Position tooltip
    const rect = event.target.getBoundingClientRect();
    tooltipElement.style.left = `${rect.left + rect.width / 2}px`;
    tooltipElement.style.top = `${rect.top - 10}px`;
    tooltipElement.style.transform = 'translate(-50%, -100%)';
  }, 300);
}

function hideTooltip() {
  clearTimeout(tooltipTimeout);
  if (tooltipElement) {
    tooltipElement.classList.remove('visible');
  }
}

// Toast Notifications
function showToast(message, type = 'info', duration = 3000) {
  const container = document.getElementById('toast-container');
  
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.setAttribute('role', 'alert');
  
  const icons = {
    success: '✓',
    error: '✕',
    warning: '⚠',
    info: 'ℹ'
  };
  
  toast.innerHTML = `
    <div class="toast-icon">${icons[type]}</div>
    <div class="toast-content">
      <div class="toast-message">${message}</div>
      <div class="toast-progress">
        <div class="toast-progress-bar"></div>
      </div>
    </div>
    <button class="btn-icon toast-close" aria-label="Fechar notificação">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <line x1="18" y1="6" x2="6" y2="18"/>
        <line x1="6" y1="6" x2="18" y2="18"/>
      </svg>
    </button>
  `;
  
  const closeBtn = toast.querySelector('.toast-close');
  closeBtn.onclick = () => removeToast(toast);
  
  const progressBar = toast.querySelector('.toast-progress-bar');
  progressBar.style.width = '100%';
  progressBar.style.transition = `width ${duration}ms linear`;
  
  container.appendChild(toast);
  
  setTimeout(() => {
    progressBar.style.width = '0%';
  }, 10);
  
  setTimeout(() => {
    removeToast(toast);
  }, duration);
}

function removeToast(toast) {
  toast.style.animation = 'slideIn 300ms reverse';
  setTimeout(() => {
    toast.remove();
  }, 300);
}

// History Management
function saveHistory() {
  const snapshot = JSON.stringify({
    wells: state.wells,
    categories: state.categories,
    plateName: state.plateName,
    plateDate: state.plateDate,
    researcher: state.researcher
  });
  state.history = state.history.slice(0, state.historyIndex + 1);
  state.history.push(snapshot);
  state.historyIndex++;
  
  // Limit history to 20 items
  if (state.history.length > 20) {
    state.history.shift();
    state.historyIndex--;
  }
  
  updateUndoRedoButtons();
}

function undo() {
  if (state.historyIndex > 0) {
    state.historyIndex--;
    restoreStateFromHistory();
    showToast('Ação desfeita', 'info');
  }
}

function redo() {
  if (state.historyIndex < state.history.length - 1) {
    state.historyIndex++;
    restoreStateFromHistory();
    showToast('Ação refeita', 'info');
  }
}

function restoreStateFromHistory() {
  const data = JSON.parse(state.history[state.historyIndex]);
  state.wells = data.wells || {};
  state.categories = data.categories || [];
  state.plateName = data.plateName || '';
  state.plateDate = data.plateDate || '';
  state.researcher = data.researcher || '';
  
  // Update UI inputs
  document.getElementById('plate-name').value = state.plateName;
  document.getElementById('plate-date').value = state.plateDate;
  document.getElementById('researcher').value = state.researcher;
  
  // Save to localStorage
  saveWells();
  saveCategories();
  savePlateData();
  
  // Re-render everything
  renderGrid();
  renderCategories();
  renderLegend();
  renderStats();
  updateUndoRedoButtons();
}

function updateUndoRedoButtons() {
  document.getElementById('undo').disabled = state.historyIndex <= 0;
  document.getElementById('redo').disabled = state.historyIndex >= state.history.length - 1;
}

// Save Wells
function saveWells() {
  setState('wells', state.wells);
}

// Event Listeners
function setupEventListeners() {
  // Theme toggle
  document.getElementById('theme-toggle').onclick = toggleTheme;
  
  // High contrast toggle
  document.getElementById('high-contrast-toggle').onclick = toggleHighContrast;
  
  // Toolbar buttons
  document.getElementById('new-layout').onclick = newLayout;
  document.getElementById('save-layout').onclick = saveLayout;
  document.getElementById('export-excel').onclick = exportExcel;
  document.getElementById('print-layout').onclick = printLayout;
  document.getElementById('undo').onclick = undo;
  document.getElementById('redo').onclick = redo;

  // More menu
  // const moreBtn = document.getElementById('more-menu');
  // const moreMenu = document.getElementById('more-menu-dropdown');
  // moreBtn.onclick = (e) => {
  //   e.stopPropagation();
  //   moreMenu.classList.toggle('visible');
  //   moreMenu.style.top = `${moreBtn.offsetTop + moreBtn.offsetHeight + 8}px`;
  //   moreMenu.style.right = '24px';
  // };
  //
  // document.addEventListener('click', () => {
  //   moreMenu.classList.remove('visible');
  // });
  
  document.getElementById('import-layout').onclick = importLayout;
  document.getElementById('select-all').onclick = selectAll;
  document.getElementById('clear-all').onclick = clearAll;
  document.getElementById('export-json').onclick = exportJSON;
  
  document.getElementById('annotate-selected').disabled = true;
  
  // Selection toolbar
  document.getElementById('apply-category').onchange = (e) => {
    if (e.target.value) {
      applyCategory(e.target.value);
      document.getElementById('annotate-selected').disabled = false;
      e.target.value = '';
    }
  };
  
  document.getElementById('annotate-selected').onclick = openAnnotationModal;
  document.getElementById('clear-selected').onclick = clearSelected;
  document.getElementById('cancel-selection').onclick = cancelSelection;
  
  // Annotation modal
  document.getElementById('close-annotation-modal').onclick = closeAnnotationModal;
  document.getElementById('cancel-annotation').onclick = closeAnnotationModal;
  document.getElementById('save-annotation').onclick = saveAnnotation;
  
  const modalBackdrop = document.getElementById('annotation-modal-backdrop');
  modalBackdrop.onclick = (e) => {
    if (e.target === modalBackdrop) {
      closeAnnotationModal();
    }
  };
  
  // Sidebar toggles
  document.getElementById('left-sidebar-toggle').onclick = () => {
    const sidebar = document.getElementById('left-sidebar');
    const btn = document.getElementById('left-sidebar-toggle');
    sidebar.classList.toggle('open');
    btn.setAttribute('aria-expanded', sidebar.classList.contains('open').toString());
  };
  
  document.getElementById('right-sidebar-toggle').onclick = () => {
    const sidebar = document.getElementById('right-sidebar');
    const btn = document.getElementById('right-sidebar-toggle');
    sidebar.classList.toggle('open');
    btn.setAttribute('aria-expanded', sidebar.classList.contains('open').toString());
  };
  
  // Plate data inputs
  document.getElementById('plate-name').oninput = (e) => {
    state.plateName = e.target.value;
    savePlateData();
  };
  document.getElementById('plate-name').onchange = () => saveHistory();
  
  document.getElementById('plate-date').onchange = (e) => {
    state.plateDate = e.target.value;
    savePlateData();
    saveHistory();
  };
  
  document.getElementById('researcher').oninput = (e) => {
    state.researcher = e.target.value;
    savePlateData();
  };
  document.getElementById('researcher').onchange = () => saveHistory();
  
  document.getElementById('category-list').onmouseover = (e) => {
    const closestItem = e.target.closest('.category-item');
    if (!closestItem) return;
    const item = closestItem.querySelector('.category-name');
    if (item) {
      Object.keys(state.wells).forEach(wellId => {
        if (state.wells[wellId].category !== state.categories.find(cat => cat.name === item.innerText).id) {
          document.getElementById(`well-${wellId}`).style.transition = 'opacity 0.2s';
          document.getElementById(`well-${wellId}`).style.opacity = '0.5';
        }
        else {
          document.getElementById(`well-${wellId}`).style.opacity = '1';
        }
      })
    }
  };
  
  document.getElementById('category-list').onmouseout = (e) => {
    document.querySelectorAll('.well').forEach(well => {
      well.style.opacity = '1';
    });
  }
  
  // Empty state button
  document.getElementById('empty-state-create').onclick = () => {
    selectAll();
    showToast('Selecione uma categoria para começar', 'info');
  };
}

// Keyboard Navigation
function setupKeyboardNavigation() {
  document.addEventListener('keydown', (e) => {
    // Ctrl/Cmd + Z: Undo
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault();
      undo();
    }
    
    // Ctrl/Cmd + Y: Redo
    if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
      e.preventDefault();
      redo();
    }
    
    // Ctrl/Cmd + S: Save
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      saveLayout();
    }
    
    // Ctrl/Cmd + A: Select All
    if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
      e.preventDefault();
      selectAll();
    }
    
    // Escape: Cancel selection/close modal
    if (e.key === 'Escape') {
      cancelSelection();
      closeAnnotationModal();
    }
  });
  
  // Arrow key navigation in grid
  document.querySelectorAll('.well').forEach(well => {
    well.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        
        if (e.key === 'Enter' || e.key === ' ') {
          well.click();
          return;
        }
        
        const wellId = well.dataset.wellId;
        const row = wellId[0];
        const col = parseInt(wellId.slice(1));
        
        let newRow = row;
        let newCol = col;
        
        if (e.key === 'ArrowUp') newRow = String.fromCharCode(row.charCodeAt(0) - 1);
        if (e.key === 'ArrowDown') newRow = String.fromCharCode(row.charCodeAt(0) + 1);
        if (e.key === 'ArrowLeft') newCol = col - 1;
        if (e.key === 'ArrowRight') newCol = col + 1;
        
        if (newRow >= 'A' && newRow <= 'H' && newCol >= 1 && newCol <= 12) {
          const newWellId = `${newRow}${newCol}`;
          const newWell = document.getElementById(`well-${newWellId}`);
          if (newWell) newWell.focus();
        }
      }
    });
  });
}

// Theme Functions
function toggleTheme() {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', state.theme);
  setState('theme', state.theme);
  renderGrid();
  renderCategories();
  renderLegend();
  renderStats();
  showToast(`Tema ${state.theme === 'dark' ? 'escuro' : 'claro'} ativado`, 'info');
}

function toggleHighContrast() {
  state.highContrast = !state.highContrast;
  document.documentElement.setAttribute('data-high-contrast', state.highContrast);
  showToast(`Modo alto contraste ${state.highContrast ? 'ativado' : 'desativado'}`, 'info');
}

// Layout Actions
function newLayout() {
  if (Object.keys(state.wells).length > 0) {
    if (confirm('Tem certeza que deseja criar um novo layout? Todos os dados atuais serão perdidos.')) {
      state.wells = {};
      state.selectedWells.clear();
      saveWells();
      renderGrid();
      renderCategories();
      renderStats();
      updateSelectionUI();
      saveHistory();
      showToast('Novo layout criado', 'success');
    }
  } else {
    showToast('Layout já está vazio', 'info');
  }
}

function saveLayout() {
  savePlateData();
  saveWells();
  showToast('Layout salvo com sucesso', 'success');
}

function savePlateData() {
  setState('plateData', {
    name: state.plateName,
    date: state.plateDate,
    researcher: state.researcher
  });
}

function exportExcel() {
  showToast('Exportando para Excel...', 'info', 2000);
  
  setTimeout(() => {
    const csv = generateCSV();
    downloadFile(csv, 'microplate-layout.csv', 'text/csv');
    showToast('Exportação concluída', 'success');
  }, 500);
}

function generateCSV() {
  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  let csv = 'Placa,' + state.plateName + '\n';
  csv += 'Data,' + state.plateDate + '\n';
  csv += 'Pesquisador,' + state.researcher + '\n\n';
  csv += ',' + Array.from({length: 12}, (_, i) => i + 1).join(',') + '\n';
  
  rows.forEach(row => {
    csv += row;
    for (let col = 1; col <= 12; col++) {
      const wellId = `${row}${col}`;
      const wellData = state.wells[wellId];
      if (wellData) {
        const category = state.categories.find(c => c.id === wellData.category);
        csv += ',' + (category ? category.name : '');
      } else {
        csv += ',';
      }
    }
    csv += '\n';
  });
  
  return csv;
}

function exportJSON() {
  const data = {
    plateName: state.plateName,
    plateDate: state.plateDate,
    researcher: state.researcher,
    wells: state.wells,
    categories: state.categories
  };
  
  const json = JSON.stringify(data, null, 2);
  downloadFile(json, 'microplate-layout.json', 'application/json');
  showToast('JSON exportado com sucesso', 'success');
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function printLayout() {
  window.print();
  showToast('Preparando impressão...', 'info');
}

function importLayout() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const data = JSON.parse(event.target.result);
          state.wells = data.wells || {};
          state.plateName = data.plateName || '';
          state.plateDate = data.plateDate || '';
          state.researcher = data.researcher || '';

          if (data.categories && data.categories.length > 0) {
            state.categories = data.categories;
            saveCategories();
          }
          
          document.getElementById('plate-name').value = state.plateName;
          document.getElementById('plate-date').value = state.plateDate;
          document.getElementById('researcher').value = state.researcher;
          
          saveWells();
          savePlateData();
          renderGrid();
          renderCategories();
          renderLegend();
          renderStats();
          saveHistory();
          showToast('Importação realizada', 'success');
        } catch (error) {
          showToast('Erro ao importar arquivo', 'error');
        }
      };
      reader.readAsText(file);
    }
  };
  input.click();
}

function selectAll() {
  state.selectedWells.clear();
  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  rows.forEach(row => {
    for (let col = 1; col <= 12; col++) {
      state.selectedWells.add(`${row}${col}`);
    }
  });
  updateSelectionUI();
  showToast('Todos os poços selecionados', 'info');
}

function clearAll() {
  if (confirm('Tem certeza que deseja limpar todos os poços?')) {
    state.wells = {};
    state.selectedWells.clear();
    saveWells();
    renderGrid();
    renderCategories();
    renderStats();
    updateSelectionUI();
    saveHistory();
    showToast('Todos os poços limpos', 'success');
  }
}

function clearSelected() {
  if (state.selectedWells.size === 0) return;
  
    state.selectedWells.forEach(wellId => {
      delete state.wells[wellId];
      document.getElementById('annotate-selected').disabled = true;
    });
    state.selectedWells.clear();
    saveWells();
    renderGrid();
    renderCategories();
    renderStats();
    updateSelectionUI();
    saveHistory();
    showToast('Poços selecionados limpos', 'success');
  // }
}

function cancelSelection() {
  state.selectedWells.clear();
  updateSelectionUI();
  document.getElementById('annotate-selected').disabled = true;
}

// Annotation Modal
function openAnnotationModal() {
  if (state.selectedWells.size === 0) {
    showToast('Selecione poços primeiro', 'warning');
    return;
  }
  
  document.getElementById('annotation-modal-backdrop').classList.add('visible');
  document.getElementById('annotation-text').focus();
}

function closeAnnotationModal() {
  document.getElementById('annotation-modal-backdrop').classList.remove('visible');
  document.getElementById('annotation-text').value = '';
}

function saveAnnotation() {
  const text = document.getElementById('annotation-text').value.trim();
  if (!text) {
    showToast('Digite uma anotação', 'warning');
    return;
  }
  
  state.selectedWells.forEach(wellId => {
    if (!state.wells[wellId]) {
      state.wells[wellId] = {};
    }
    state.wells[wellId].annotation = text;
  });
  
  saveWells();
  renderGrid();
  closeAnnotationModal();
  state.selectedWells.clear();
  updateSelectionUI();
  saveHistory();
  showToast('Anotação adicionada', 'success');
  document.getElementById('annotate-selected').disabled = true;
}

// Initialize on load
window.addEventListener('DOMContentLoaded', init);