import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Plus, LayoutGrid, Briefcase, Home, Share2, Menu, X, Smartphone, Monitor, Sparkles, Zap, CheckCircle2, Bell } from 'lucide-react';
import { AppState, Workspace, Note, Task, ItemType, SynapseItem, SubTask } from './types';
import { ItemCard } from './components/ItemCard';
import { Button } from './components/Button';
import { Modal } from './components/Modal';
import { optimizeNote, generateSubtasks } from './services/geminiService';

// --- INITIAL STATE ---
const DEFAULT_WORKSPACE_ID = 'ws-1';
const INITIAL_STATE: AppState = {
  workspaces: [
    { id: 'ws-1', name: 'My Brain', icon: '🧠' },
    { id: 'ws-2', name: 'Work Projects', icon: '💼' },
    { id: 'ws-3', name: 'Life & Goals', icon: '🌱' },
  ],
  items: [
    {
      id: 'note-1',
      workspaceId: 'ws-1',
      type: ItemType.NOTE,
      title: 'Welcome to Quicky Tasker! 👋',
      content: 'We redesigned your workspace to be simpler and more joyful. \n\n✨ Try the AI Magic button to polish your notes.\n🚀 Add a new task to get started.',
      tags: ['welcome', 'start'],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ],
  activeWorkspaceId: DEFAULT_WORKSPACE_ID,
};

function App() {
  // --- STATE ---
  const [state, setState] = useState<AppState>(() => {
    const saved = localStorage.getItem('quicky_tasker_state');
    if (!saved) {
        const old = localStorage.getItem('synapse_state');
        return old ? JSON.parse(old) : INITIAL_STATE;
    }
    return JSON.parse(saved);
  });

  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isModalOpen, setModalOpen] = useState(false);
  const [isSyncModalOpen, setSyncModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SynapseItem | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState(Notification.permission);

  // Form State
  const [formData, setFormData] = useState<{
    title: string;
    content: string;
    type: ItemType;
    priority: 'low' | 'medium' | 'high';
    dueDate: string; // Used for DateTime input
    tags: string;
  }>({
    title: '',
    content: '',
    type: ItemType.NOTE,
    priority: 'medium',
    dueDate: '',
    tags: '',
  });

  // --- EFFECT: PERSISTENCE ---
  useEffect(() => {
    localStorage.setItem('quicky_tasker_state', JSON.stringify(state));
  }, [state]);

  // --- EFFECT: NOTIFICATION CHECKER ---
  useEffect(() => {
    const checkReminders = () => {
        if (Notification.permission !== 'granted') return;
        
        const now = Date.now();
        let stateChanged = false;

        const updatedItems = state.items.map(item => {
            if (item.type === ItemType.TASK) {
                const task = item as Task;
                // Check if task is active, has a due date, notification not sent, and is due (within last minute or passed)
                if (!task.completed && task.dueDate && !task.reminderSent) {
                    const dueTime = new Date(task.dueDate).getTime();
                    if (dueTime <= now) {
                        // Send Notification
                        new Notification(`Reminder: ${task.title}`, {
                            body: task.description || 'This task is due now!',
                            icon: '/favicon.ico' // Fallback icon
                        });
                        stateChanged = true;
                        return { ...task, reminderSent: true };
                    }
                }
            }
            return item;
        });

        if (stateChanged) {
            setState(prev => ({ ...prev, items: updatedItems }));
        }
    };

    // Check every 30 seconds
    const intervalId = setInterval(checkReminders, 30000);
    return () => clearInterval(intervalId);
  }, [state.items]);


  // --- HELPERS ---
  const requestNotificationPermission = async () => {
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    if (permission === 'granted') {
        alert("Notifications enabled! 🔔");
    }
  };

  // Convert ISO (UTC) to Local DateTime string for input value
  const toLocalInputString = (isoString: string) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    const offset = date.getTimezoneOffset() * 60000;
    const localISOTime = new Date(date.getTime() - offset).toISOString().slice(0, 16);
    return localISOTime;
  };

  // --- ACTIONS ---

  const switchWorkspace = (id: string) => {
    setState(prev => ({ ...prev, activeWorkspaceId: id }));
    setSidebarOpen(false);
  };

  const deleteItem = (id: string) => {
    if (!confirm('Are you sure you want to remove this?')) return;
    setState(prev => ({
      ...prev,
      items: prev.items.filter(i => i.id !== id)
    }));
  };

  const toggleTaskComplete = (id: string) => {
    setState(prev => ({
      ...prev,
      items: prev.items.map(i => {
        if (i.id === id && i.type === ItemType.TASK) {
          return { ...i, completed: !(i as Task).completed, updatedAt: Date.now() };
        }
        return i;
      })
    }));
  };

  const handleEdit = (item: SynapseItem) => {
    setEditingItem(item);
    if (item.type === ItemType.NOTE) {
      const note = item as Note;
      setFormData({
        title: note.title,
        content: note.content,
        type: ItemType.NOTE,
        priority: 'medium',
        dueDate: '',
        tags: note.tags.join(', '),
      });
    } else {
      const task = item as Task;
      setFormData({
        title: task.title,
        content: task.description || '',
        type: ItemType.TASK,
        priority: task.priority,
        dueDate: task.dueDate ? toLocalInputString(task.dueDate) : '',
        tags: '',
      });
    }
    setModalOpen(true);
  };

  const handleCreate = () => {
    setEditingItem(null);
    setFormData({
      title: '',
      content: '',
      type: ItemType.NOTE,
      priority: 'medium',
      dueDate: '',
      tags: '',
    });
    setModalOpen(true);
  };

  const saveItem = () => {
    if (!formData.title.trim()) return;

    const timestamp = Date.now();
    let newItem: SynapseItem;

    if (formData.type === ItemType.NOTE) {
      newItem = {
        id: editingItem ? editingItem.id : `note-${timestamp}`,
        workspaceId: state.activeWorkspaceId,
        type: ItemType.NOTE,
        title: formData.title,
        content: formData.content,
        tags: formData.tags.split(',').map(t => t.trim()).filter(Boolean),
        createdAt: editingItem ? editingItem.createdAt : timestamp,
        updatedAt: timestamp,
      } as Note;
    } else {
      const existingSubtasks = editingItem && editingItem.type === ItemType.TASK ? (editingItem as Task).subtasks : [];
      const existingCompleted = editingItem && editingItem.type === ItemType.TASK ? (editingItem as Task).completed : false;
      const existingReminderSent = editingItem && editingItem.type === ItemType.TASK ? (editingItem as Task).reminderSent : false;
      
      // If due date changed to future, reset reminderSent
      const newDueDateISO = formData.dueDate ? new Date(formData.dueDate).toISOString() : null;
      let reminderSent = existingReminderSent;
      
      if (editingItem && (editingItem as Task).dueDate !== newDueDateISO) {
          // Date changed, reset reminder if it's in the future
          if (newDueDateISO && new Date(newDueDateISO).getTime() > Date.now()) {
              reminderSent = false;
          }
      }

      newItem = {
        id: editingItem ? editingItem.id : `task-${timestamp}`,
        workspaceId: state.activeWorkspaceId,
        type: ItemType.TASK,
        title: formData.title,
        description: formData.content,
        priority: formData.priority,
        dueDate: newDueDateISO,
        completed: existingCompleted,
        subtasks: existingSubtasks,
        reminderSent: reminderSent,
        createdAt: editingItem ? editingItem.createdAt : timestamp,
        updatedAt: timestamp,
      } as Task;
    }

    setState(prev => {
      const otherItems = editingItem ? prev.items.filter(i => i.id !== editingItem.id) : prev.items;
      return { ...prev, items: [newItem, ...otherItems] };
    });
    setModalOpen(false);
  };

  // --- AI HANDLERS ---
  const handleAIOptimize = async (item: SynapseItem) => {
    setAiLoading(true);
    try {
      if (item.type === ItemType.NOTE) {
        const optimizedContent = await optimizeNote(item as Note);
        setState(prev => ({
          ...prev,
          items: prev.items.map(i => i.id === item.id ? { ...i, content: optimizedContent, updatedAt: Date.now() } as Note : i)
        }));
      } else if (item.type === ItemType.TASK) {
        const task = item as Task;
        const subtaskTexts = await generateSubtasks(task.title, task.description);
        const subtasks: SubTask[] = subtaskTexts.map((text, idx) => ({
             id: `st-${Date.now()}-${idx}`,
             text,
             completed: false
        }));
        setState(prev => ({
            ...prev,
            items: prev.items.map(i => i.id === item.id ? { ...i, subtasks, updatedAt: Date.now() } as Task : i)
        }));
      }
    } catch (e) {
      alert("AI Service Unreachable. Please check your network.");
    } finally {
      setAiLoading(false);
    }
  };

  // --- SYNC HANDLERS ---
  const handleExportState = () => {
    const data = JSON.stringify(state);
    const b64 = btoa(unescape(encodeURIComponent(data)));
    navigator.clipboard.writeText(b64);
    alert('Copied! 📋\nPaste this code into the Import box on your other device.');
  };

  const handleImportState = () => {
    const input = prompt("Paste your Sync Code here:");
    if (!input) return;
    try {
        const decoded = decodeURIComponent(escape(atob(input)));
        const newState = JSON.parse(decoded);
        if (newState.workspaces && newState.items) {
            setState(newState);
            setSyncModalOpen(false);
            alert("Success! Your workspaces are in sync. 🚀");
        } else {
            throw new Error("Invalid payload structure");
        }
    } catch(e) {
        alert("Oops! That code looks invalid.");
    }
  };

  // --- VIEW HELPERS ---
  const activeWorkspace = state.workspaces.find(w => w.id === state.activeWorkspaceId);
  const visibleItems = state.items.filter(i => i.workspaceId === state.activeWorkspaceId);
  
  const sortedItems = useMemo(() => {
    return [...visibleItems].sort((a, b) => {
       if (a.type === ItemType.TASK && b.type === ItemType.TASK) {
           const ta = a as Task;
           const tb = b as Task;
           if (ta.completed !== tb.completed) return ta.completed ? 1 : -1;
           const pMap = { high: 3, medium: 2, low: 1 };
           if (pMap[ta.priority] !== pMap[tb.priority]) return pMap[tb.priority] - pMap[ta.priority];
       }
       return b.updatedAt - a.updatedAt;
    });
  }, [visibleItems]);


  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-text font-sans">
      
      {/* MOBILE HEADER */}
      <div className="fixed top-0 left-0 right-0 h-16 bg-background/80 backdrop-blur-xl border-b border-white/5 flex items-center justify-between px-4 md:hidden z-40">
        <div className="flex items-center gap-3">
           <button onClick={() => setSidebarOpen(true)} className="p-2 text-muted hover:text-white rounded-lg active:bg-white/5 transition-colors">
             <Menu size={24} />
           </button>
           <span className="font-display font-bold text-lg bg-gradient-to-r from-white to-white/60 bg-clip-text text-transparent">Quicky Tasker</span>
        </div>
        <button onClick={handleCreate} className="bg-primary text-white rounded-xl p-2.5 shadow-lg shadow-primary/20 active:scale-95 transition-all">
            <Plus size={20} />
        </button>
      </div>

      {/* SIDEBAR */}
      <aside className={`
        fixed inset-y-0 left-0 z-50 w-72 bg-surface/95 backdrop-blur-xl border-r border-white/5 transform transition-transform duration-300 ease-in-out
        md:relative md:translate-x-0 md:bg-transparent
        ${isSidebarOpen ? 'translate-x-0 shadow-2xl shadow-black/50' : '-translate-x-full'}
      `}>
        <div className="p-6 flex flex-col h-full">
            <div className="flex items-center justify-between mb-10">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-primary to-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                      <Zap size={20} className="text-white fill-white" />
                    </div>
                    <div>
                        <h1 className="text-lg font-display font-bold leading-none">Quicky</h1>
                        <span className="text-sm text-muted font-medium">Tasker</span>
                    </div>
                </div>
                <button onClick={() => setSidebarOpen(false)} className="md:hidden text-muted hover:text-white p-2">
                    <X size={20} />
                </button>
            </div>

            <div className="mb-8">
                <h2 className="text-xs font-semibold text-muted/50 uppercase tracking-wider mb-4 px-2">Workspaces</h2>
                <div className="space-y-1">
                    {state.workspaces.map(ws => (
                        <button
                            key={ws.id}
                            onClick={() => switchWorkspace(ws.id)}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 group ${
                                state.activeWorkspaceId === ws.id 
                                ? 'bg-white/10 text-white shadow-inner' 
                                : 'text-muted hover:text-white hover:bg-white/5'
                            }`}
                        >
                            <span className="text-lg group-hover:scale-110 transition-transform">{ws.icon}</span>
                            {ws.name}
                        </button>
                    ))}
                </div>
            </div>

            <div className="mt-auto space-y-3">
                 {/* Notification Permission Button */}
                 {notificationPermission !== 'granted' && (
                    <button 
                        onClick={requestNotificationPermission}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 transition-colors border border-amber-500/20"
                    >
                        <Bell size={18} />
                        <span>Enable Reminders</span>
                    </button>
                )}

                <button 
                    onClick={() => setSyncModalOpen(true)}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-muted hover:text-white hover:bg-white/5 transition-colors border border-transparent hover:border-white/5"
                >
                    <Share2 size={18} />
                    <span>Sync Devices</span>
                </button>
            </div>
        </div>
      </aside>

      {/* OVERLAY for mobile sidebar */}
      {isSidebarOpen && (
        <div 
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden animate-fade-in"
            onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* MAIN CONTENT */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative">
          
          {/* DESKTOP HEADER */}
          <header className="hidden md:flex items-center justify-between px-8 py-6 border-b border-white/5 bg-background/50 backdrop-blur-md sticky top-0 z-20">
              <div>
                  <h2 className="text-2xl font-display font-bold text-white flex items-center gap-3">
                    <span className="text-3xl">{activeWorkspace?.icon}</span> 
                    {activeWorkspace?.name}
                  </h2>
                  <p className="text-sm text-muted mt-1 font-medium">
                      {visibleItems.length} active items
                  </p>
              </div>
              <Button onClick={handleCreate} size="md" className="gap-2">
                  <Plus size={18} />
                  New Entry
              </Button>
          </header>

          {/* SCROLLABLE AREA */}
          <div className="flex-1 overflow-y-auto p-4 md:p-8 pt-20 md:pt-8 scroll-smooth">
              {visibleItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-[70vh] text-center px-6 animate-fade-in">
                      <div className="w-24 h-24 bg-surfaceHighlight rounded-3xl flex items-center justify-center mb-6 shadow-xl shadow-black/20 rotate-3 transition-transform hover:rotate-6">
                        <CheckCircle2 size={48} className="text-primary opacity-80" />
                      </div>
                      <h3 className="text-2xl font-display font-bold text-white mb-2">All Caught Up!</h3>
                      <p className="text-muted max-w-sm mb-8 leading-relaxed">
                        This workspace is empty. Enjoy the peace, or start something new to get moving.
                      </p>
                      <Button onClick={handleCreate} size="lg" className="animate-bounce-subtle">
                        Create First Task
                      </Button>
                  </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 pb-20">
                    {sortedItems.map(item => (
                        <ItemCard 
                            key={item.id} 
                            item={item} 
                            onDelete={deleteItem}
                            onEdit={handleEdit}
                            onToggleComplete={toggleTaskComplete}
                            onOptimize={handleAIOptimize}
                        />
                    ))}
                </div>
              )}
          </div>
          
          {/* AI LOADING INDICATOR */}
          {aiLoading && (
              <div className="absolute bottom-8 right-8 bg-surfaceHighlight border border-primary/30 text-white px-5 py-3 rounded-full shadow-2xl flex items-center gap-3 animate-slide-up z-50">
                  <div className="relative">
                    <Sparkles size={18} className="text-primary animate-spin-slow" />
                    <div className="absolute inset-0 bg-primary blur-md opacity-50"></div>
                  </div>
                  <span className="text-sm font-semibold tracking-wide">AI Magic Working...</span>
              </div>
          )}
      </main>

      {/* CREATE/EDIT MODAL */}
      <Modal 
        isOpen={isModalOpen} 
        onClose={() => setModalOpen(false)} 
        title={editingItem ? `Edit ${editingItem.type === ItemType.NOTE ? 'Note' : 'Task'}` : 'New Entry'}
      >
        <div className="space-y-5">
            {/* TYPE SELECTOR (Only on create) */}
            {!editingItem && (
                <div className="flex gap-1 p-1.5 bg-surfaceHighlight rounded-xl mb-6">
                    <button 
                        className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all duration-200 ${formData.type === ItemType.NOTE ? 'bg-primary text-white shadow-lg' : 'text-muted hover:text-white hover:bg-white/5'}`}
                        onClick={() => setFormData({...formData, type: ItemType.NOTE})}
                    >
                        Note
                    </button>
                    <button 
                        className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all duration-200 ${formData.type === ItemType.TASK ? 'bg-primary text-white shadow-lg' : 'text-muted hover:text-white hover:bg-white/5'}`}
                        onClick={() => setFormData({...formData, type: ItemType.TASK})}
                    >
                        Task
                    </button>
                </div>
            )}

            <div>
                <label className="block text-xs font-bold text-muted/70 uppercase tracking-wider mb-2">Title</label>
                <input 
                    type="text" 
                    value={formData.title}
                    onChange={e => setFormData({...formData, title: e.target.value})}
                    className="w-full bg-surfaceHighlight border border-white/5 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-primary/50 focus:border-primary/50 outline-none transition-all placeholder:text-muted/30"
                    placeholder="What's on your mind?"
                    autoFocus
                />
            </div>

            {formData.type === ItemType.TASK && (
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-bold text-muted/70 uppercase tracking-wider mb-2">Priority</label>
                        <select 
                            value={formData.priority}
                            onChange={e => setFormData({...formData, priority: e.target.value as any})}
                            className="w-full bg-surfaceHighlight border border-white/5 rounded-xl px-4 py-3 text-white outline-none focus:ring-2 focus:ring-primary/50"
                        >
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-muted/70 uppercase tracking-wider mb-2 flex items-center gap-2">
                             Reminder & Due Date
                             <Bell size={12} className="text-primary" />
                        </label>
                        <input 
                            type="datetime-local"
                            value={formData.dueDate}
                            onChange={e => setFormData({...formData, dueDate: e.target.value})}
                            className="w-full bg-surfaceHighlight border border-white/5 rounded-xl px-4 py-3 text-white outline-none focus:ring-2 focus:ring-primary/50 [color-scheme:dark]" 
                        />
                    </div>
                </div>
            )}

            <div>
                <label className="block text-xs font-bold text-muted/70 uppercase tracking-wider mb-2">
                    {formData.type === ItemType.NOTE ? 'Content' : 'Description'}
                </label>
                <textarea 
                    value={formData.content}
                    onChange={e => setFormData({...formData, content: e.target.value})}
                    className="w-full bg-surfaceHighlight border border-white/5 rounded-xl px-4 py-3 text-white h-32 focus:ring-2 focus:ring-primary/50 outline-none resize-none placeholder:text-muted/30"
                    placeholder="Add details, thoughts, or subtasks context..."
                />
            </div>

            {formData.type === ItemType.NOTE && (
                 <div>
                    <label className="block text-xs font-bold text-muted/70 uppercase tracking-wider mb-2">Tags</label>
                    <input 
                        type="text" 
                        value={formData.tags}
                        onChange={e => setFormData({...formData, tags: e.target.value})}
                        className="w-full bg-surfaceHighlight border border-white/5 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-primary/50 outline-none placeholder:text-muted/30"
                        placeholder="work, personal, urgent"
                    />
                </div>
            )}

            <div className="flex justify-end gap-3 mt-8">
                <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
                <Button onClick={saveItem} className="px-6">Save Item</Button>
            </div>
        </div>
      </Modal>

      {/* SYNC MODAL */}
      <Modal
        isOpen={isSyncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        title="Sync Devices"
      >
        <div className="space-y-8">
            <div className="bg-primary/10 border border-primary/20 p-5 rounded-2xl">
                <p className="text-sm text-primary/80 leading-relaxed">
                    <span className="font-bold">How to Sync:</span> Since Quicky Tasker is privacy-focused and offline-first, we don't store your data on a server. Copy the code from one device and paste it into the other to sync.
                </p>
            </div>

            <div className="grid grid-cols-2 gap-5">
                <div className="p-6 border border-white/5 bg-surfaceHighlight/50 rounded-2xl hover:bg-surfaceHighlight transition-all cursor-pointer group text-center" onClick={handleExportState}>
                    <div className="w-12 h-12 mx-auto mb-4 bg-surfaceHighlight rounded-full flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                        <Monitor size={24} className="text-muted group-hover:text-primary transition-colors" />
                    </div>
                    <h3 className="font-bold text-white mb-1">Export</h3>
                    <p className="text-xs text-muted">Copy current data</p>
                </div>
                <div className="p-6 border border-white/5 bg-surfaceHighlight/50 rounded-2xl hover:bg-surfaceHighlight transition-all cursor-pointer group text-center" onClick={handleImportState}>
                    <div className="w-12 h-12 mx-auto mb-4 bg-surfaceHighlight rounded-full flex items-center justify-center group-hover:bg-accent/20 transition-colors">
                        <Smartphone size={24} className="text-muted group-hover:text-accent transition-colors" />
                    </div>
                    <h3 className="font-bold text-white mb-1">Import</h3>
                    <p className="text-xs text-muted">Paste data code</p>
                </div>
            </div>
        </div>
      </Modal>

    </div>
  );
}

export default App;