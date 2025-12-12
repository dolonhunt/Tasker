import React from 'react';
import { SynapseItem, ItemType, Task, Note } from '../types';
import { Trash2, Edit2, CheckCircle, Circle, Sparkles, Calendar, Clock, Bell } from 'lucide-react';

interface ItemCardProps {
  item: SynapseItem;
  onDelete: (id: string) => void;
  onEdit: (item: SynapseItem) => void;
  onToggleComplete?: (id: string) => void;
  onOptimize?: (item: SynapseItem) => void;
}

export const ItemCard: React.FC<ItemCardProps> = ({ item, onDelete, onEdit, onToggleComplete, onOptimize }) => {
  const isTask = item.type === ItemType.TASK;
  const isCompleted = isTask ? (item as Task).completed : false;

  const priorityConfig = {
    low: { bg: 'bg-blue-500/10', text: 'text-blue-400', label: 'Low' },
    medium: { bg: 'bg-yellow-500/10', text: 'text-yellow-400', label: 'Medium' },
    high: { bg: 'bg-red-500/10', text: 'text-red-400', label: 'High' },
  };

  const formatDateTime = (isoString: string) => {
    const date = new Date(isoString);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    
    // If today, just show time
    if (isToday) {
        return `Today, ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
    
    return date.toLocaleString([], { 
      month: 'short', 
      day: 'numeric', 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  return (
    <div className={`
      group relative rounded-2xl p-5 transition-all duration-300 animate-slide-up
      ${isCompleted ? 'bg-surface/40' : 'bg-surface hover:bg-surfaceHighlight'}
      border border-white/5 hover:border-white/10 hover:shadow-xl hover:shadow-black/20
    `}>
      {/* Header */}
      <div className="flex justify-between items-start mb-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          {isTask && (
            <button 
              onClick={(e) => { e.stopPropagation(); onToggleComplete && onToggleComplete(item.id); }}
              className={`mt-1 transition-all duration-300 transform active:scale-90 ${isCompleted ? 'text-primary' : 'text-muted hover:text-primary'}`}
            >
              {isCompleted ? <CheckCircle size={22} className="fill-current" /> : <Circle size={22} />}
            </button>
          )}
          <div className="flex-1 min-w-0">
            <h3 className={`font-semibold text-lg leading-tight truncate pr-2 text-text transition-all ${isCompleted ? 'line-through opacity-50' : ''}`}>
              {item.title}
            </h3>
            <div className="flex items-center gap-2 mt-1.5">
               {isTask && (
                 <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase font-bold tracking-wider ${priorityConfig[(item as Task).priority].bg} ${priorityConfig[(item as Task).priority].text}`}>
                   {priorityConfig[(item as Task).priority].label}
                 </span>
               )}
               {!isTask && (
                 <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 uppercase font-bold tracking-wider">
                   Note
                 </span>
               )}
            </div>
          </div>
        </div>

        {/* Actions - Visible on Hover (Desktop) / Always (Mobile) */}
        <div className="flex gap-1 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          {onOptimize && (
            <button 
                onClick={(e) => { e.stopPropagation(); onOptimize(item); }} 
                className="text-primary hover:bg-primary/10 p-2 rounded-lg transition-colors"
                title="AI Magic"
            >
              <Sparkles size={16} />
            </button>
          )}
          <button onClick={(e) => { e.stopPropagation(); onEdit(item); }} className="text-muted hover:text-white hover:bg-white/10 p-2 rounded-lg transition-colors">
            <Edit2 size={16} />
          </button>
          <button onClick={(e) => { e.stopPropagation(); onDelete(item.id); }} className="text-muted hover:text-accent hover:bg-accent/10 p-2 rounded-lg transition-colors">
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className={`text-sm text-muted mb-4 line-clamp-3 whitespace-pre-wrap leading-relaxed ${isCompleted ? 'opacity-50' : ''}`}>
        {item.type === ItemType.NOTE 
          ? (item as Note).content 
          : (item as Task).description || <span className="italic opacity-50">No details provided...</span>}
      </div>

      {/* Subtasks Preview */}
      {isTask && (item as Task).subtasks.length > 0 && !isCompleted && (
          <div className="mb-4 space-y-2 pl-1">
             {(item as Task).subtasks.slice(0, 3).map(st => (
                 <div key={st.id} className="flex items-center gap-2 text-xs text-muted/80">
                    <div className={`w-1.5 h-1.5 rounded-full transition-colors ${st.completed ? 'bg-primary' : 'bg-white/20'}`} />
                    <span className={st.completed ? 'line-through decoration-white/30' : ''}>{st.text}</span>
                 </div>
             ))}
             {(item as Task).subtasks.length > 3 && (
               <div className="text-[10px] text-muted/50 font-medium pl-3.5">
                 + {(item as Task).subtasks.length - 3} more steps
               </div>
             )}
          </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between pt-3 border-t border-white/5">
        <div className="flex gap-3 text-xs text-muted/60 font-medium">
            {isTask && (item as Task).dueDate && (
                <span className={`flex items-center gap-1.5 ${new Date((item as Task).dueDate!).getTime() < Date.now() && !isCompleted ? 'text-accent' : 'text-primary/80'}`}>
                    <Bell size={12} className={new Date((item as Task).dueDate!).getTime() < Date.now() && !isCompleted ? 'animate-pulse' : ''} />
                    {formatDateTime((item as Task).dueDate!)}
                </span>
            )}
            {!isTask && (item as Note).tags.length > 0 && (
                <div className="flex gap-1.5 overflow-hidden">
                    {(item as Note).tags.slice(0, 3).map(tag => (
                        <span key={tag} className="text-muted/60">#{tag}</span>
                    ))}
                </div>
            )}
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-muted/40 font-mono">
           <Clock size={10} />
           {new Date(item.updatedAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
        </div>
      </div>
    </div>
  );
};