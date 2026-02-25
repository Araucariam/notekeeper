(function () {
  'use strict';

  // ========================================
  // DOM READY HELPER
  // ========================================
  const $ = id => document.getElementById(id);

  // ========================================
  // PWA - SERVICE WORKER
  // ========================================
  let swRegistration = null;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => {
        swRegistration = reg;
        console.log('[SW] Enregistré');

        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (nw) {
            nw.addEventListener('statechange', () => {
              if (nw.state === 'activated') {
                showToast('App mise à jour !', 'info');
              }
            });
          }
        });
      })
      .catch(err => console.error('[SW] Erreur:', err));
  }

  // ========================================
  // PWA - INSTALLATION
  // ========================================

  // ========================================
  // PWA - INSTALLATION
  // ========================================
  var deferredPrompt = null;
  var elBanner = document.getElementById('installBanner');
  var elBtnInstall = document.getElementById('installAccept');
  var elBtnLater = document.getElementById('installDismiss');

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true;
  }

  // Écouter le prompt
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    console.log('[PWA] prompt intercepté');

    var dismissed = localStorage.getItem('nk_install_dismissed');
    if (dismissed) {
      var days = (Date.now() - parseInt(dismissed)) / 86400000;
      if (days < 7) return;
    }

    if (!isStandalone() && elBanner) {
      elBanner.classList.remove('hidden');
    }
  });

  // Bouton Installer
  if (elBtnInstall) {
    elBtnInstall.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();

      if (!deferredPrompt) {
        var ua = navigator.userAgent.toLowerCase();
        var msg = 'Menu du navigateur → Ajouter à l\'écran d\'accueil';
        if (ua.indexOf('chrome') !== -1 && ua.indexOf('android') !== -1) {
          msg = 'Menu ⋮ en haut → "Installer l\'application"';
        } else if (ua.indexOf('safari') !== -1) {
          msg = 'Bouton Partager ↑ → "Sur l\'écran d\'accueil"';
        }
        showToast(msg, 'info', 6000);
        if (elBanner) elBanner.classList.add('hidden');
        return;
      }

      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function (result) {
        console.log('[PWA] choix:', result.outcome);
        if (result.outcome === 'accepted') {
          showToast('Installation en cours...', 'success');
        }
        deferredPrompt = null;
        if (elBanner) elBanner.classList.add('hidden');
      });
    });
  }

  // Bouton Plus tard
  if (elBtnLater) {
    elBtnLater.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      console.log('[PWA] plus tard cliqué');
      if (elBanner) elBanner.classList.add('hidden');
      localStorage.setItem('nk_install_dismissed', String(Date.now()));
    });
  }

  // Déjà installée
  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    if (elBanner) elBanner.classList.add('hidden');
    localStorage.removeItem('nk_install_dismissed');
    showToast('NoteKeeper installé !', 'success');
  });

  // Si déjà en standalone
  if (isStandalone() && elBanner) {
    elBanner.classList.add('hidden');
  }
  
  


  // ========================================
  // STORAGE
  // ========================================
  const KEYS = {
    NOTES: 'nk_notes',
    HUE: 'nk_hue',
    MODE: 'nk_mode',
    SORT: 'nk_sort'
  };

  function loadNotes() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.NOTES)) || [];
    } catch (e) {
      return [];
    }
  }

  function saveNotes(n) {
    try {
      localStorage.setItem(KEYS.NOTES, JSON.stringify(n));
    } catch (e) {
      showToast('Erreur sauvegarde', 'error');
    }
  }

  function pref(key, val) {
    if (val !== undefined) {
      localStorage.setItem(key, val);
      return val;
    }
    return localStorage.getItem(key);
  }

  // ========================================
  // STATE
  // ========================================
  let notes = loadNotes();
  let currentFilter = 'all';
  let currentTagFilter = null;
  let currentSourceFilter = null;
  let currentSort = pref(KEYS.SORT) || 'date-desc';
  let searchQuery = '';
  let editingNoteId = null;
  let deleteNoteId = null;
  let currentTags = [];
  let viewingNoteId = null;

  // ========================================
  // DOM REFS
  // ========================================
  const sidebar = $('sidebar');
  const sidebarOverlay = $('sidebarOverlay');
  const pageTitle = $('pageTitle');
  const searchBar = $('searchBar');
  const searchInput = $('searchInput');
  const sortMenu = $('sortMenu');
  const notesContainer = $('notesContainer');
  const emptyState = $('emptyState');
  const noteModal = $('noteModal');
  const modalTitleEl = $('modalTitle');
  const viewModal = $('viewModal');
  const viewTitle = $('viewTitle');
  const viewBody = $('viewBody');
  const deleteModal = $('deleteModal');
  const darkToggle = $('darkToggle');
  const tagCloud = $('tagCloud');
  const sourceList = $('sourceList');
  const activeFilters = $('activeFilters');
  const filterChips = $('filterChips');
  const toastContainer = $('toastContainer');

  const noteTitleInput = $('noteTitle');
  const noteContentInput = $('noteContent');
  const noteSourceTypeInput = $('noteSourceType');
  const noteUrlInput = $('noteUrl');
  const noteAuthorInput = $('noteAuthor');
  const tagInput = $('tagInput');
  const tagsDisplay = $('tagsDisplay');
  const tagSuggestions = $('tagSuggestions');
  const notePriorityInput = $('notePriority');
  const noteDateInput = $('noteDate');
  const notePersonalInput = $('notePersonal');

  // ========================================
  // THEME
  // ========================================
  function applyHue(hue) {
    document.documentElement.style.setProperty('--hue', hue);
    pref(KEYS.HUE, hue);
    document.querySelectorAll('.theme-dot').forEach(function (d) {
      d.classList.toggle('active', d.dataset.hue === String(hue));
    });
  }

  function applyMode(mode) {
    document.documentElement.setAttribute('data-theme', mode);
    darkToggle.checked = (mode === 'dark');
    pref(KEYS.MODE, mode);
  }

  applyHue(pref(KEYS.HUE) || '270');
  applyMode(pref(KEYS.MODE) || 'dark');

  document.querySelectorAll('.theme-dot').forEach(function (d) {
    d.addEventListener('click', function () {
      applyHue(d.dataset.hue);
    });
  });

  darkToggle.addEventListener('change', function () {
    applyMode(darkToggle.checked ? 'dark' : 'light');
  });

  // ========================================
  // SIDEBAR
  // ========================================
  function openSidebar() {
    sidebar.classList.add('open');
    sidebarOverlay.classList.add('active');
  }

  function closeSidebar() {
    sidebar.classList.remove('open');
    sidebarOverlay.classList.remove('active');
  }

  $('openSidebar').addEventListener('click', openSidebar);
  $('closeSidebar').addEventListener('click', closeSidebar);
  sidebarOverlay.addEventListener('click', closeSidebar);

  var touchStartX = 0;
  sidebar.addEventListener('touchstart', function (e) {
    touchStartX = e.touches[0].clientX;
  }, { passive: true });

  sidebar.addEventListener('touchmove', function (e) {
    if (touchStartX - e.touches[0].clientX > 80) closeSidebar();
  }, { passive: true });

  document.querySelectorAll('.nav-item[data-filter]').forEach(function (item) {
    item.addEventListener('click', function () {
      currentFilter = item.dataset.filter;
      currentTagFilter = null;
      currentSourceFilter = null;

      document.querySelectorAll('.nav-item[data-filter]').forEach(function (i) {
        i.classList.remove('active');
      });
      item.classList.add('active');

      var titles = { all: 'Toutes les notes', favorites: 'Favoris', archived: 'Archives' };
      pageTitle.textContent = titles[currentFilter] || 'Notes';

      closeSidebar();
      renderNotes();
    });
  });

  // ========================================
  // SEARCH
  // ========================================
  $('btnSearch').addEventListener('click', function () {
    searchBar.classList.toggle('active');
    if (searchBar.classList.contains('active')) {
      searchInput.focus();
    } else {
      searchInput.value = '';
      searchQuery = '';
      renderNotes();
    }
  });

  $('clearSearch').addEventListener('click', function () {
    searchInput.value = '';
    searchQuery = '';
    renderNotes();
    searchInput.focus();
  });

  searchInput.addEventListener('input', function () {
    searchQuery = searchInput.value.trim().toLowerCase();
    renderNotes();
  });

  // ========================================
  // SORT
  // ========================================
  $('btnSort').addEventListener('click', function (e) {
    e.stopPropagation();
    sortMenu.classList.toggle('active');
  });

  document.addEventListener('click', function (e) {
    if (!sortMenu.contains(e.target)) {
      sortMenu.classList.remove('active');
    }
  });

  document.querySelectorAll('.sort-option').forEach(function (opt) {
    if (opt.dataset.sort === currentSort) opt.classList.add('active');

    opt.addEventListener('click', function () {
      currentSort = opt.dataset.sort;
      pref(KEYS.SORT, currentSort);

      document.querySelectorAll('.sort-option').forEach(function (o) {
        o.classList.remove('active');
      });
      opt.classList.add('active');
      sortMenu.classList.remove('active');
      renderNotes();
    });
  });

  // ========================================
  // HELPERS
  // ========================================
  var SOURCE_ICONS = {
    web: 'language', ai: 'smart_toy', social: 'group',
    article: 'article', video: 'play_circle', podcast: 'podcasts',
    book: 'menu_book', other: 'more_horiz'
  };

  var SOURCE_LABELS = {
    web: 'Web', ai: 'AI', social: 'Social',
    article: 'Article', video: 'Vidéo', podcast: 'Podcast',
    book: 'Livre', other: 'Autre'
  };

  function escapeHtml(str) {
    if (!str) return '';
    var d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

  function formatDate(str) {
    try {
      return new Date(str).toLocaleDateString('fr-FR', {
        day: 'numeric', month: 'short', year: 'numeric'
      });
    } catch (e) {
      return str;
    }
  }

  function todayStr() {
    return new Date().toISOString().slice(0, 10);
  }

  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
  }

  // ========================================
  // RENDER NOTES
  // ========================================
  function getFilteredNotes() {
    var filtered = notes.slice();

    if (currentFilter === 'favorites') {
      filtered = filtered.filter(function (n) { return n.favorite; });
    } else if (currentFilter === 'archived') {
      filtered = filtered.filter(function (n) { return n.archived; });
    } else {
      filtered = filtered.filter(function (n) { return !n.archived; });
    }

    if (currentTagFilter) {
      filtered = filtered.filter(function (n) {
        return n.tags && n.tags.indexOf(currentTagFilter) !== -1;
      });
    }

    if (currentSourceFilter) {
      filtered = filtered.filter(function (n) {
        return n.sourceType === currentSourceFilter;
      });
    }

    if (searchQuery) {
      filtered = filtered.filter(function (n) {
        var h = [n.title, n.content, n.url, n.author, n.personal]
          .concat(n.tags || []).join(' ').toLowerCase();
        return h.indexOf(searchQuery) !== -1;
      });
    }

    filtered.sort(function (a, b) {
      switch (currentSort) {
        case 'date-desc': return new Date(b.date) - new Date(a.date);
        case 'date-asc': return new Date(a.date) - new Date(b.date);
        case 'title-asc': return (a.title || '').localeCompare(b.title || '');
        case 'title-desc': return (b.title || '').localeCompare(a.title || '');
        case 'source': return (a.sourceType || '').localeCompare(b.sourceType || '');
        default: return 0;
      }
    });

    return filtered;
  }

  function renderNotes() {
    var filtered = getFilteredNotes();

    if (filtered.length === 0) {
      notesContainer.innerHTML = '';
      notesContainer.hidden = true;
      emptyState.hidden = false;
    } else {
      emptyState.hidden = true;
      notesContainer.hidden = false;
      notesContainer.innerHTML = filtered.map(createNoteCard).join('');
    }

    updateStats();
    updateSidebar();
    updateActiveFilters();
  }

  function createNoteCard(note) {
    var icon = SOURCE_ICONS[note.sourceType] || 'language';
    var label = SOURCE_LABELS[note.sourceType] || 'Web';
    var dateStr = note.date ? formatDate(note.date) : '';
    var tags = (note.tags || []).map(function (t) {
      return '<span class="note-tag">#' + escapeHtml(t) + '</span>';
    }).join('');
    var pClass = 'priority-' + (note.priority || 'medium');
    var favClass = note.favorite ? 'active' : '';
    var archIcon = note.archived ? 'unarchive' : 'archive';

    return '<div class="note-card ' + pClass + '" data-id="' + note.id + '" onclick="app.viewNote(\'' + note.id + '\')">'
      + '<div class="note-top-row">'
      + '<div class="note-title">' + escapeHtml(note.title) + '</div>'
      + '<div class="note-actions" onclick="event.stopPropagation()">'
      + '<button class="btn-icon btn-fav ' + favClass + '" onclick="app.toggleFav(\'' + note.id + '\')" aria-label="Favori"><span class="material-symbols-outlined">star</span></button>'
      + '<button class="btn-icon" onclick="app.archiveNote(\'' + note.id + '\')" aria-label="Archiver"><span class="material-symbols-outlined">' + archIcon + '</span></button>'
      + '<button class="btn-icon" onclick="app.editNote(\'' + note.id + '\')" aria-label="Modifier"><span class="material-symbols-outlined">edit</span></button>'
      + '<button class="btn-icon" onclick="app.requestDelete(\'' + note.id + '\')" aria-label="Supprimer"><span class="material-symbols-outlined">delete</span></button>'
      + '</div></div>'
      + '<div class="note-preview">' + escapeHtml(note.content) + '</div>'
      + '<div class="note-meta">'
      + '<span class="note-source-badge"><span class="material-symbols-outlined">' + icon + '</span>' + label + '</span>'
      + (dateStr ? '<span class="note-date"><span class="material-symbols-outlined">schedule</span>' + dateStr + '</span>' : '')
      + (note.author ? '<span class="note-author"><span class="material-symbols-outlined">person</span>' + escapeHtml(note.author) + '</span>' : '')
      + (note.url ? '<span class="note-url-indicator"><span class="material-symbols-outlined">link</span>Lien</span>' : '')
      + '</div>'
      + (tags ? '<div class="note-tags">' + tags + '</div>' : '')
      + '</div>';
  }

  // ========================================
  // STATS & SIDEBAR
  // ========================================
  function updateStats() {
    var active = notes.filter(function (n) { return !n.archived; });
    var favs = notes.filter(function (n) { return n.favorite; });
    var allTags = {};
    notes.forEach(function (n) {
      (n.tags || []).forEach(function (t) { allTags[t] = true; });
    });

    $('statTotal').textContent = active.length;
    $('statTags').textContent = Object.keys(allTags).length;
    $('statFavs').textContent = favs.length;
    $('badgeAll').textContent = active.length;
    $('badgeFav').textContent = favs.length;
    $('badgeArchive').textContent = notes.filter(function (n) { return n.archived; }).length;
  }

  function updateSidebar() {
    var tagCounts = {};
    notes.filter(function (n) { return !n.archived; }).forEach(function (n) {
      (n.tags || []).forEach(function (t) {
        tagCounts[t] = (tagCounts[t] || 0) + 1;
      });
    });

    var sortedTags = Object.keys(tagCounts).sort(function (a, b) {
      return tagCounts[b] - tagCounts[a];
    });

    if (sortedTags.length) {
      tagCloud.innerHTML = sortedTags.map(function (tag) {
        var cls = currentTagFilter === tag ? 'active' : '';
        return '<span class="tag-chip ' + cls + '" onclick="app.filterByTag(\'' + escapeHtml(tag) + '\')">#' + escapeHtml(tag) + ' <span class="tag-count">' + tagCounts[tag] + '</span></span>';
      }).join('');
    } else {
      tagCloud.innerHTML = '<span style="font-size:0.82rem;color:var(--text-muted)">Aucun tag</span>';
    }

    var srcCounts = {};
    notes.filter(function (n) { return !n.archived; }).forEach(function (n) {
      var st = n.sourceType || 'web';
      srcCounts[st] = (srcCounts[st] || 0) + 1;
    });

    var srcKeys = Object.keys(srcCounts).sort(function (a, b) {
      return srcCounts[b] - srcCounts[a];
    });

    if (srcKeys.length) {
      sourceList.innerHTML = srcKeys.map(function (type) {
        return '<button class="source-item" onclick="app.filterBySource(\'' + type + '\')"><span class="material-symbols-outlined">' + (SOURCE_ICONS[type] || 'language') + '</span>' + (SOURCE_LABELS[type] || type) + ' (' + srcCounts[type] + ')</button>';
      }).join('');
    } else {
      sourceList.innerHTML = '<span style="font-size:0.82rem;color:var(--text-muted)">Aucune source</span>';
    }
  }

  function updateActiveFilters() {
    var has = currentTagFilter || currentSourceFilter;
    activeFilters.hidden = !has;

    if (has) {
      var chips = '';
      if (currentTagFilter) {
        chips += '<span class="filter-chip">#' + escapeHtml(currentTagFilter) + '<span class="material-symbols-outlined remove-filter" onclick="app.clearTagFilter()">close</span></span>';
      }
      if (currentSourceFilter) {
        chips += '<span class="filter-chip">' + (SOURCE_LABELS[currentSourceFilter] || currentSourceFilter) + '<span class="material-symbols-outlined remove-filter" onclick="app.clearSourceFilter()">close</span></span>';
      }
      filterChips.innerHTML = chips;
    }
  }

  $('clearFilters').addEventListener('click', function () {
    currentTagFilter = null;
    currentSourceFilter = null;
    renderNotes();
  });

  // ========================================
  // NOTE MODAL
  // ========================================
  function openNoteModal(note) {
    editingNoteId = note ? note.id : null;
    modalTitleEl.textContent = note ? 'Modifier la note' : 'Nouvelle note';

    noteTitleInput.value = note ? note.title : '';
    noteContentInput.value = note ? note.content : '';
    noteSourceTypeInput.value = note ? (note.sourceType || 'web') : 'web';
    noteUrlInput.value = note ? (note.url || '') : '';
    noteAuthorInput.value = note ? (note.author || '') : '';
    notePriorityInput.value = note ? (note.priority || 'medium') : 'medium';
    noteDateInput.value = note ? (note.date || todayStr()) : todayStr();
    notePersonalInput.value = note ? (note.personal || '') : '';

    currentTags = note ? (note.tags || []).slice() : [];
    renderEditTags();

    noteModal.classList.add('active');
    setTimeout(function () { noteTitleInput.focus(); }, 350);
  }

  function closeNoteModal() {
    noteModal.classList.remove('active');
    editingNoteId = null;
    currentTags = [];
    tagSuggestions.classList.remove('visible');
  }

  $('fabAdd').addEventListener('click', function () { openNoteModal(); });
  $('closeModal').addEventListener('click', closeNoteModal);
  $('cancelNote').addEventListener('click', closeNoteModal);

  noteModal.addEventListener('click', function (e) {
    if (e.target === noteModal) closeNoteModal();
  });

  $('saveNote').addEventListener('click', function () {
    var title = noteTitleInput.value.trim();
    var content = noteContentInput.value.trim();

    if (!title) {
      showToast('Le titre est requis', 'error');
      noteTitleInput.focus();
      return;
    }
    if (!content) {
      showToast('Le contenu est requis', 'error');
      noteContentInput.focus();
      return;
    }

    var now = new Date().toISOString();

    if (editingNoteId) {
      for (var i = 0; i < notes.length; i++) {
        if (notes[i].id === editingNoteId) {
          notes[i].title = title;
          notes[i].content = content;
          notes[i].sourceType = noteSourceTypeInput.value;
          notes[i].url = noteUrlInput.value.trim();
          notes[i].author = noteAuthorInput.value.trim();
          notes[i].tags = currentTags.slice();
          notes[i].priority = notePriorityInput.value;
          notes[i].date = noteDateInput.value || todayStr();
          notes[i].personal = notePersonalInput.value.trim();
          notes[i].updatedAt = now;
          break;
        }
      }
      showToast('Note mise à jour', 'success');
    } else {
      notes.unshift({
        id: generateId(),
        title: title,
        content: content,
        sourceType: noteSourceTypeInput.value,
        url: noteUrlInput.value.trim(),
        author: noteAuthorInput.value.trim(),
        tags: currentTags.slice(),
        priority: notePriorityInput.value,
        date: noteDateInput.value || todayStr(),
        personal: notePersonalInput.value.trim(),
        favorite: false,
        archived: false,
        createdAt: now,
        updatedAt: now
      });
      showToast('Note créée !', 'success');
    }

    saveNotes(notes);
    closeNoteModal();
    renderNotes();
  });

  // ========================================
  // TAGS INPUT
  // ========================================
  function renderEditTags() {
    tagsDisplay.innerHTML = currentTags.map(function (tag) {
      return '<span class="tag-editable">#' + escapeHtml(tag) + '<span class="material-symbols-outlined remove-tag" onclick="app.removeTag(\'' + escapeHtml(tag) + '\')">close</span></span>';
    }).join('');
  }

  function addTag() {
    var val = tagInput.value.trim().toLowerCase().replace(/[^a-z0-9àâäéèêëïîôùûüÿçæœ_-]/gi, '');
    if (val && currentTags.indexOf(val) === -1) {
      currentTags.push(val);
      renderEditTags();
      tagInput.value = '';
      tagSuggestions.classList.remove('visible');
    }
  }

  $('addTagBtn').addEventListener('click', addTag);

  tagInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addTag();
    }
  });

  tagInput.addEventListener('input', function () {
    var val = tagInput.value.trim().toLowerCase();
    if (!val) {
      tagSuggestions.classList.remove('visible');
      return;
    }

    var allTags = {};
    notes.forEach(function (n) {
      (n.tags || []).forEach(function (t) { allTags[t] = true; });
    });

    var matches = Object.keys(allTags).filter(function (t) {
      return t.indexOf(val) !== -1 && currentTags.indexOf(t) === -1;
    }).slice(0, 6);

    if (matches.length) {
      tagSuggestions.innerHTML = matches.map(function (t) {
        return '<div class="tag-suggestion-item" onclick="app.selectTag(\'' + escapeHtml(t) + '\')"><span class="material-symbols-outlined">sell</span>' + escapeHtml(t) + '</div>';
      }).join('');
      tagSuggestions.classList.add('visible');
    } else {
      tagSuggestions.classList.remove('visible');
    }
  });

  // ========================================
  // VIEW NOTE
  // ========================================
  function viewNote(id) {
    var note = null;
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === id) { note = notes[i]; break; }
    }
    if (!note) return;

    viewingNoteId = id;
    viewTitle.textContent = note.title;

    var icon = SOURCE_ICONS[note.sourceType] || 'language';
    var label = SOURCE_LABELS[note.sourceType] || 'Web';

    var prioStyle, prioLabel;
    if (note.priority === 'high') {
      prioStyle = 'background:var(--danger-surface);color:var(--danger)';
      prioLabel = '🔴 Haute';
    } else if (note.priority === 'low') {
      prioStyle = 'background:oklch(0.30 0.08 145);color:var(--success)';
      prioLabel = '🟢 Basse';
    } else {
      prioStyle = 'background:oklch(0.30 0.08 85);color:var(--warning)';
      prioLabel = '🟡 Moyenne';
    }

    var html = '<div class="view-section"><div class="note-meta" style="margin-bottom:0">'
      + '<span class="note-source-badge"><span class="material-symbols-outlined">' + icon + '</span>' + label + '</span>'
      + (note.date ? '<span class="note-date"><span class="material-symbols-outlined">schedule</span>' + formatDate(note.date) + '</span>' : '')
      + (note.author ? '<span class="note-author"><span class="material-symbols-outlined">person</span>' + escapeHtml(note.author) + '</span>' : '')
      + '<span class="note-source-badge" style="' + prioStyle + '">' + prioLabel + '</span>'
      + '</div></div>';

    html += '<div class="view-section"><div class="view-section-title"><span class="material-symbols-outlined">edit_note</span>Contenu</div><div class="view-content">' + escapeHtml(note.content) + '</div></div>';

    if (note.url) {
      html += '<div class="view-section"><div class="view-section-title"><span class="material-symbols-outlined">link</span>Référence</div><a href="' + escapeHtml(note.url) + '" target="_blank" rel="noopener" class="view-link"><span class="material-symbols-outlined">open_in_new</span>' + escapeHtml(note.url) + '</a></div>';
    }

    if (note.tags && note.tags.length) {
      html += '<div class="view-section"><div class="view-section-title"><span class="material-symbols-outlined">sell</span>Tags</div><div class="note-tags">' + note.tags.map(function (t) { return '<span class="note-tag">#' + escapeHtml(t) + '</span>'; }).join('') + '</div></div>';
    }

    if (note.personal) {
      html += '<div class="view-section"><div class="view-section-title"><span class="material-symbols-outlined">comment</span>Notes personnelles</div><div class="view-personal">' + escapeHtml(note.personal) + '</div></div>';
    }

    html += '<div class="view-section" style="margin-bottom:0"><div style="font-size:0.72rem;color:var(--text-muted)">Créée le ' + (note.createdAt ? formatDate(note.createdAt) : '—') + (note.updatedAt ? ' · Modifiée le ' + formatDate(note.updatedAt) : '') + '</div></div>';

    viewBody.innerHTML = html;
    viewModal.classList.add('active');
  }

  $('closeView').addEventListener('click', function () {
    viewModal.classList.remove('active');
    viewingNoteId = null;
  });

  viewModal.addEventListener('click', function (e) {
    if (e.target === viewModal) {
      viewModal.classList.remove('active');
      viewingNoteId = null;
    }
  });

  $('editFromView').addEventListener('click', function () {
    viewModal.classList.remove('active');
    var note = null;
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === viewingNoteId) { note = notes[i]; break; }
    }
    if (note) openNoteModal(note);
  });

  // ========================================
  // ACTIONS
  // ========================================
  function toggleFav(id) {
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === id) {
        notes[i].favorite = !notes[i].favorite;
        saveNotes(notes);
        renderNotes();
        showToast(notes[i].favorite ? 'Ajouté aux favoris' : 'Retiré des favoris', 'info');
        break;
      }
    }
  }

  function archiveNote(id) {
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === id) {
        notes[i].archived = !notes[i].archived;
        saveNotes(notes);
        renderNotes();
        showToast(notes[i].archived ? 'Archivée' : 'Désarchivée', 'info');
        break;
      }
    }
  }

  function editNote(id) {
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === id) { openNoteModal(notes[i]); break; }
    }
  }

  function requestDelete(id) {
    deleteNoteId = id;
    deleteModal.classList.add('active');
  }

  $('cancelDelete').addEventListener('click', function () {
    deleteModal.classList.remove('active');
    deleteNoteId = null;
  });

  deleteModal.addEventListener('click', function (e) {
    if (e.target === deleteModal) {
      deleteModal.classList.remove('active');
      deleteNoteId = null;
    }
  });

  $('confirmDelete').addEventListener('click', function () {
    if (deleteNoteId) {
      notes = notes.filter(function (n) { return n.id !== deleteNoteId; });
      saveNotes(notes);
      deleteModal.classList.remove('active');
      deleteNoteId = null;
      renderNotes();
      showToast('Note supprimée', 'success');
    }
  });

  // ========================================
  // EXPORT / IMPORT
  // ========================================
  $('btnExport').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(notes, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'notekeeper-' + todayStr() + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(notes.length + ' notes exportées', 'success');
    closeSidebar();
  });

  $('btnImport').addEventListener('click', function () {
    $('importFile').click();
  });

  $('importFile').addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function (evt) {
      try {
        var imported = JSON.parse(evt.target.result);
        if (!Array.isArray(imported)) throw new Error('bad');
        var count = 0;
        imported.forEach(function (note) {
          if (note.id && note.title) {
            var exists = false;
            for (var j = 0; j < notes.length; j++) {
              if (notes[j].id === note.id) { exists = true; break; }
            }
            if (!exists) { notes.push(note); count++; }
          }
        });
        saveNotes(notes);
        renderNotes();
        showToast(count + ' notes importées', 'success');
      } catch (err) {
        showToast('Fichier invalide', 'error');
      }
      $('importFile').value = '';
    };
    reader.readAsText(file);
    closeSidebar();
  });

  // ========================================
  // TOAST
  // ========================================
  function showToast(message, type, duration) {
    var dur = duration || 3000;
    var icons = { success: 'check_circle', error: 'error', info: 'info' };
    var toast = document.createElement('div');
    toast.className = 'toast ' + (type || 'info');
    toast.innerHTML = '<span class="material-symbols-outlined">' + (icons[type] || 'info') + '</span>' + escapeHtml(message);
    toastContainer.appendChild(toast);

    setTimeout(function () {
      toast.classList.add('removing');
      toast.addEventListener('animationend', function () {
        toast.remove();
      });
    }, dur);
  }

  // ========================================
  // KEYBOARD
  // ========================================
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (deleteModal.classList.contains('active')) {
        deleteModal.classList.remove('active');
        deleteNoteId = null;
      } else if (noteModal.classList.contains('active')) {
        closeNoteModal();
      } else if (viewModal.classList.contains('active')) {
        viewModal.classList.remove('active');
        viewingNoteId = null;
      } else if (sidebar.classList.contains('open')) {
        closeSidebar();
      } else if (sortMenu.classList.contains('active')) {
        sortMenu.classList.remove('active');
      }
    }

    if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
      e.preventDefault();
      openNoteModal();
    }

    if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
      e.preventDefault();
      searchBar.classList.add('active');
      searchInput.focus();
    }
  });

  // ========================================
  // PUBLIC API
  // ========================================
  window.app = {
    viewNote: viewNote,
    toggleFav: toggleFav,
    archiveNote: archiveNote,
    editNote: editNote,
    requestDelete: requestDelete,

    filterByTag: function (tag) {
      currentTagFilter = (currentTagFilter === tag) ? null : tag;
      closeSidebar();
      renderNotes();
    },

    filterBySource: function (source) {
      currentSourceFilter = (currentSourceFilter === source) ? null : source;
      closeSidebar();
      renderNotes();
    },

    clearTagFilter: function () {
      currentTagFilter = null;
      renderNotes();
    },

    clearSourceFilter: function () {
      currentSourceFilter = null;
      renderNotes();
    },

    removeTag: function (tag) {
      currentTags = currentTags.filter(function (t) { return t !== tag; });
      renderEditTags();
    },

    selectTag: function (tag) {
      if (currentTags.indexOf(tag) === -1) {
        currentTags.push(tag);
        renderEditTags();
      }
      tagInput.value = '';
      tagSuggestions.classList.remove('visible');
    }
  };

  // ========================================
  // INIT
  // ========================================
  renderNotes();

  // Si en standalone, cacher la bannière install
  if (isStandalone()) {
    if (installBanner) installBanner.hidden = true;
  }

})();