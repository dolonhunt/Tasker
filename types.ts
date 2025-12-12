export enum ItemType {
  NOTE = 'NOTE',
  TASK = 'TASK',
}

export interface SubTask {
  id: string;
  text: string;
  completed: boolean;
}

export interface BaseItem {
  id: string;
  workspaceId: string;
  createdAt: number;
  updatedAt: number;
  title: string;
}

export interface Note extends BaseItem {
  type: ItemType.NOTE;
  content: string;
  tags: string[];
}

export interface Task extends BaseItem {
  type: ItemType.TASK;
  dueDate: string | null; // ISO string
  priority: 'low' | 'medium' | 'high';
  completed: boolean;
  subtasks: SubTask[];
  description?: string;
  reminderSent?: boolean;
}

export interface Workspace {
  id: string;
  name: string;
  icon: string;
}

export type SynapseItem = Note | Task;

export interface AppState {
  workspaces: Workspace[];
  items: SynapseItem[];
  activeWorkspaceId: string;
}