import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  ScrollView,
  StyleSheet,
} from 'react-native';
import firestore from '@react-native-firebase/firestore';
import auth from '@react-native-firebase/auth';
import AppInput from '../components/AppInput';
import AppButton from '../components/AppButton';

type Task = {
  id: string;
  title: string;
  description: string;
  priority: 'Low' | 'Medium' | 'High';
  completed: boolean;
  deadline: string;
  dateTime: string;
  category?: string;
  createdAt?: any;
};

type SortOption = 'dateTime' | 'deadline' | 'priority' | 'mixed';
type FilterOption = 'all' | 'completed' | 'pending' | 'high' | 'medium' | 'low';

const HomeScreen = ({ navigation }: any) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [filteredTasks, setFilteredTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High'>('Low');
  const [deadline, setDeadline] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [category, setCategory] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('mixed');
  const [filterBy, setFilterBy] = useState<FilterOption>('all');

  /** Priority weights for mixed sorting algorithm */
  const priorityWeight = { High: 3, Medium: 2, Low: 1 };

  /** 🔐 Check Authentication */
  useEffect(() => {
    const unsubscribe = auth().onAuthStateChanged(user => {
      setIsAuthenticated(!!user);
      if (!user) {
        Alert.alert('Error', 'Please login first');
      }
    });
    return unsubscribe;
  }, []);

  /** 🔹 Fetch Tasks from Firestore */
  useEffect(() => {
    const uid = auth().currentUser?.uid;
    if (!uid) {
      console.log('No user authenticated');
      return;
    }

    console.log('Setting up Firestore listener for user:', uid);

    const unsubscribe = firestore()
      .collection('users')
      .doc(uid)
      .collection('tasks')
      .onSnapshot(
        snapshot => {
          console.log('Firestore snapshot received:', snapshot.size, 'docs');
          const list: Task[] = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
              id: doc.id,
              title: data.title || '',
              description: data.description || '',
              priority: data.priority || 'Low',
              completed: data.completed || false,
              deadline: data.deadline || '',
              dateTime: data.dateTime || '',
              category: data.category || '',
              createdAt: data.createdAt,
            };
          });
          setTasks(list);
        },
        error => {
          console.error('Firestore error:', error);
          Alert.alert('Error', `Failed to load tasks: ${error.message}`);
        }
      );

    return () => {
      console.log('Cleaning up Firestore listener');
      unsubscribe();
    };
  }, [isAuthenticated]);

  /** 🔄 Sort and Filter Tasks */
  useEffect(() => {
    let result = [...tasks];

    // Apply filter
    switch (filterBy) {
      case 'completed':
        result = result.filter(t => t.completed);
        break;
      case 'pending':
        result = result.filter(t => !t.completed);
        break;
      case 'high':
        result = result.filter(t => t.priority === 'High');
        break;
      case 'medium':
        result = result.filter(t => t.priority === 'Medium');
        break;
      case 'low':
        result = result.filter(t => t.priority === 'Low');
        break;
    }

    // Apply sort
    switch (sortBy) {
      case 'dateTime':
        result.sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime());
        break;
      case 'deadline':
        result.sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
        break;
      case 'priority':
        result.sort((a, b) => priorityWeight[b.priority] - priorityWeight[a.priority]);
        break;
      case 'mixed':
        // Mixed algorithm: Priority + Deadline proximity
        result.sort((a, b) => {
          const now = new Date().getTime();
          const aDeadline = new Date(a.deadline).getTime();
          const bDeadline = new Date(b.deadline).getTime();
          const aDaysLeft = (aDeadline - now) / (1000 * 60 * 60 * 24);
          const bDaysLeft = (bDeadline - now) / (1000 * 60 * 60 * 24);

          // Score: Higher priority + closer deadline = higher score
          const aScore = priorityWeight[a.priority] * 10 - aDaysLeft;
          const bScore = priorityWeight[b.priority] * 10 - bDaysLeft;

          return bScore - aScore; // Higher score first
        });
        break;
    }

    setFilteredTasks(result);
  }, [tasks, sortBy, filterBy]);

  /** ➕ ADD / ✏️ UPDATE TASK */
  const saveTask = async () => {
    const uid = auth().currentUser?.uid;

    if (!uid) {
      Alert.alert('Error', 'User not authenticated. Please login.');
      return;
    }

    if (!title.trim()) {
      Alert.alert('Validation Error', 'Title is required');
      return;
    }

    if (!deadline.trim() || !dateTime.trim()) {
      Alert.alert('Validation Error', 'Date-time and deadline are required');
      return;
    }

    setLoading(true);

    const taskData = {
      title: title.trim(),
      description: description.trim(),
      priority,
      deadline: deadline.trim(),
      dateTime: dateTime.trim(),
      category: category.trim(),
    };

    try {
      const ref = firestore()
        .collection('users')
        .doc(uid)
        .collection('tasks');

      if (editId) {
        // ✏️ UPDATE
        console.log('Updating task:', editId);
        await ref.doc(editId).update({
          ...taskData,
          updatedAt: firestore.FieldValue.serverTimestamp(),
        });
        Alert.alert('Success', 'Task updated successfully');
        setEditId(null);
      } else {
        // ➕ ADD
        console.log('Adding new task');
        await ref.add({
          ...taskData,
          completed: false,
          createdAt: firestore.FieldValue.serverTimestamp(),
          updatedAt: firestore.FieldValue.serverTimestamp(),
        });
        Alert.alert('Success', 'Task added successfully');
      }

      // Clear form
      clearForm();
    } catch (e: any) {
      console.error('Save task error:', e);
      Alert.alert('Error', `Failed to save task: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  /** ✔ COMPLETE */
  const toggleComplete = async (id: string, completed: boolean) => {
    const uid = auth().currentUser?.uid;
    if (!uid) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }

    try {
      console.log('Toggling complete for task:', id);
      await firestore()
        .collection('users')
        .doc(uid)
        .collection('tasks')
        .doc(id)
        .update({
          completed: !completed,
          updatedAt: firestore.FieldValue.serverTimestamp(),
        });
    } catch (e: any) {
      console.error('Toggle complete error:', e);
      Alert.alert('Error', `Failed to update task: ${e.message}`);
    }
  };

  /** 🗑 DELETE */
  const deleteTask = async (id: string) => {
    const uid = auth().currentUser?.uid;

    if (!uid) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }

    Alert.alert(
      'Delete Task',
      'Are you sure you want to delete this task?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              console.log('Deleting task:', id);
              await firestore()
                .collection('users')
                .doc(uid)
                .collection('tasks')
                .doc(id)
                .delete();
              Alert.alert('Success', 'Task deleted successfully');
            } catch (e: any) {
              console.error('Delete task error:', e);
              Alert.alert('Error', `Delete failed: ${e.message}`);
            }
          },
        },
      ]
    );
  };

  /** ✏️ EDIT */
  const editTask = (task: Task) => {
    setTitle(task.title);
    setDescription(task.description);
    setPriority(task.priority);
    setDeadline(task.deadline);
    setDateTime(task.dateTime);
    setCategory(task.category || '');
    setEditId(task.id);
  };

  /** ❌ CANCEL EDIT */
  const clearForm = () => {
    setTitle('');
    setDescription('');
    setDeadline('');
    setDateTime('');
    setCategory('');
    setPriority('Low');
    setEditId(null);
  };

  /** 🚪 LOGOUT */
  const handleLogout = async () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          try {
            await auth().signOut();
          } catch (e: any) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  };

  if (!isAuthenticated) {
    return (
      <View style={styles.centerContainer}>
        <Text>Please login to view your tasks</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>
            {editId ? ' Edit Task' : ' My Tasks'}
          </Text>
          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>

        {/* Task Form */}
        <View style={styles.formContainer}>
          <AppInput
            placeholder="Task Title *"
            value={title}
            onChangeText={setTitle}
          />

          <AppInput
            placeholder="Description"
            value={description}
            onChangeText={setDescription}
            multiline
          />

          <AppInput
            placeholder="Date-Time (YYYY-MM-DD HH:MM) *"
            value={dateTime}
            onChangeText={setDateTime}
          />

          <AppInput
            placeholder="Deadline (YYYY-MM-DD) *"
            value={deadline}
            onChangeText={setDeadline}
          />

          <AppInput
            placeholder="Category (Optional)"
            value={category}
            onChangeText={setCategory}
          />

          {/* Priority Selector */}
          <Text style={styles.label}>Priority:</Text>
          <View style={styles.priorityContainer}>
            {(['Low', 'Medium', 'High'] as const).map(p => (
              <TouchableOpacity
                key={p}
                onPress={() => setPriority(p)}
                style={[
                  styles.priorityBtn,
                  priority === p && styles.priorityBtnActive,
                  p === 'High' && priority === p && styles.highPriority,
                  p === 'Medium' && priority === p && styles.mediumPriority,
                  p === 'Low' && priority === p && styles.lowPriority,
                ]}
              >
                <Text
                  style={[
                    styles.priorityText,
                    priority === p && styles.priorityTextActive,
                  ]}
                >
                  {p}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {editId && (
            <TouchableOpacity onPress={clearForm} style={styles.cancelBtn}>
              <Text style={styles.cancelText}> Cancel Edit</Text>
            </TouchableOpacity>
          )}

          <AppButton
            title={loading ? 'Saving...' : editId ? 'Update Task' : 'Add Task'}
            onPress={saveTask}
            disabled={loading}
          />

          {loading && <ActivityIndicator size="large" color="#6200EA" style={{ marginTop: 10 }} />}
        </View>

        {/* Sort and Filter Controls */}
        <View style={styles.controlsContainer}>
          <Text style={styles.controlLabel}>Sort By:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[
              { key: 'mixed', label: ' Smart' },
              { key: 'dateTime', label: ' Date-Time' },
              { key: 'deadline', label: ' Deadline' },
              { key: 'priority', label: ' Priority' },
            ].map(option => (
              <TouchableOpacity
                key={option.key}
                onPress={() => setSortBy(option.key as SortOption)}
                style={[
                  styles.filterBtn,
                  sortBy === option.key && styles.filterBtnActive,
                ]}
              >
                <Text style={[styles.filterText, sortBy === option.key && styles.filterTextActive]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.controlLabel}>Filter:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[
              { key: 'all', label: 'All' },
              { key: 'pending', label: 'Pending' },
              { key: 'completed', label: 'Completed' },
              { key: 'high', label: 'High' },
              { key: 'medium', label: 'Medium' },
              { key: 'low', label: 'Low' },
            ].map(option => (
              <TouchableOpacity
                key={option.key}
                onPress={() => setFilterBy(option.key as FilterOption)}
                style={[
                  styles.filterBtn,
                  filterBy === option.key && styles.filterBtnActive,
                ]}
              >
                <Text style={[styles.filterText, filterBy === option.key && styles.filterTextActive]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Task List */}
        <Text style={styles.listTitle}>
           Tasks ({filteredTasks.length})
        </Text>

        {filteredTasks.length === 0 && (
          <Text style={styles.emptyText}>
            No tasks found. Add your first task above!
          </Text>
        )}

        <FlatList
          data={filteredTasks}
          keyExtractor={item => item.id}
          scrollEnabled={false}
          renderItem={({ item }) => (
            <View
              style={[
                styles.taskCard,
                item.completed && styles.taskCardCompleted,
              ]}
            >
              <View
                style={[
                  styles.priorityIndicator,
                  item.priority === 'High' && styles.highIndicator,
                  item.priority === 'Medium' && styles.mediumIndicator,
                  item.priority === 'Low' && styles.lowIndicator,
                ]}
              />

              <View style={styles.taskContent}>
                <Text style={[styles.taskTitle, item.completed && styles.taskTitleCompleted]}>
                  {item.title}
                </Text>

                {item.description ? (
                  <Text style={styles.taskDescription}>{item.description}</Text>
                ) : null}

                {item.category ? (
                  <Text style={styles.taskCategory}>🏷️ {item.category}</Text>
                ) : null}

                <View style={styles.taskMeta}>
                  <Text style={styles.metaText}>📌 {item.priority}</Text>
                  <Text style={styles.metaText}>📅 {item.dateTime}</Text>
                  <Text style={styles.metaText}>⏰ {item.deadline}</Text>
                </View>

                <Text style={[styles.statusText, item.completed ? styles.statusCompleted : styles.statusPending]}>
                  {item.completed ? '✅ Completed' : '⏳ Pending'}
                </Text>

                <View style={styles.actionButtons}>
                  <TouchableOpacity
                    onPress={() => toggleComplete(item.id, item.completed)}
                    style={[styles.actionBtn, item.completed ? styles.undoBtn : styles.completeBtn]}
                  >
                    <Text style={styles.actionBtnText}>
                      {item.completed ? 'Undo' : 'Complete'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity onPress={() => editTask(item)} style={[styles.actionBtn, styles.editBtn]}>
                    <Text style={styles.actionBtnText}>Edit</Text>
                  </TouchableOpacity>

                  <TouchableOpacity onPress={() => deleteTask(item.id)} style={[styles.actionBtn, styles.deleteBtn]}>
                    <Text style={styles.actionBtnText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    padding: 16,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    marginTop: 10,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#6200EA',
  },
  logoutBtn: {
    backgroundColor: '#1f04a6ff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  logoutText: {
    color: '#FFF',
    fontWeight: 'bold',
  },
  formContainer: {
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
    marginTop: 10,
  },
  priorityContainer: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  priorityBtn: {
    flex: 1,
    padding: 12,
    marginRight: 8,
    backgroundColor: '#E0E0E0',
    borderRadius: 8,
    alignItems: 'center',
  },
  priorityBtnActive: {
    backgroundColor: '#6200EA',
  },
  highPriority: {
    backgroundColor: '#F44336',
  },
  mediumPriority: {
    backgroundColor: '#FF9800',
  },
  lowPriority: {
    backgroundColor: '#4CAF50',
  },
  priorityText: {
    color: '#333',
    fontWeight: '600',
  },
  priorityTextActive: {
    color: '#FFF',
  },
  cancelBtn: {
    padding: 12,
    backgroundColor: '#FF5252',
    borderRadius: 8,
    marginBottom: 10,
    alignItems: 'center',
  },
  cancelText: {
    color: '#FFF',
    fontWeight: 'bold',
  },
  controlsContainer: {
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    elevation: 2,
  },
  controlLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
    marginTop: 8,
  },
  filterBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#E0E0E0',
    borderRadius: 20,
    marginRight: 8,
  },
  filterBtnActive: {
    backgroundColor: '#6200EA',
  },
  filterText: {
    color: '#333',
    fontSize: 12,
    fontWeight: '600',
  },
  filterTextActive: {
    color: '#FFF',
  },
  listTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  emptyText: {
    textAlign: 'center',
    color: '#999',
    fontSize: 14,
    marginTop: 20,
    marginBottom: 20,
  },
  taskCard: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderRadius: 12,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    overflow: 'hidden',
  },
  taskCardCompleted: {
    backgroundColor: '#E8F5E9',
  },
  priorityIndicator: {
    width: 6,
  },
  highIndicator: {
    backgroundColor: '#F44336',
  },
  mediumIndicator: {
    backgroundColor: '#FF9800',
  },
  lowIndicator: {
    backgroundColor: '#4CAF50',
  },
  taskContent: {
    flex: 1,
    padding: 16,
  },
  taskTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  taskTitleCompleted: {
    textDecorationLine: 'line-through',
    color: '#666',
  },
  taskDescription: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  taskCategory: {
    fontSize: 12,
    color: '#6200EA',
    marginBottom: 8,
    fontWeight: '600',
  },
  taskMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 8,
  },
  metaText: {
    fontSize: 12,
    color: '#666',
    marginRight: 12,
    marginBottom: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  statusCompleted: {
    color: '#4CAF50',
  },
  statusPending: {
    color: '#FF9800',
  },
  actionButtons: {
    flexDirection: 'row',
  },
  actionBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    marginRight: 8,
  },
  completeBtn: {
    backgroundColor: '#4CAF50',
  },
  undoBtn: {
    backgroundColor: '#FF9800',
  },
  editBtn: {
    backgroundColor: '#2196F3',
  },
  deleteBtn: {
    backgroundColor: '#F44336',
  },
  actionBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
});

export default HomeScreen;