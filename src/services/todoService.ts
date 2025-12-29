import firestore from '@react-native-firebase/firestore';
import auth from '@react-native-firebase/auth';
import { Todo } from '../types/Todo';

const todosRef = () =>
  firestore()
    .collection('users')
    .doc(auth().currentUser?.uid)
    .collection('todos');

export const addTodo = async (todo: Omit<Todo, 'id'>) => {
  await todosRef().add(todo);
};

export const getTodos = (callback: (todos: Todo[]) => void) => {
  return todosRef()
    .orderBy('createdAt', 'desc')
    .onSnapshot(snapshot => {
      const todos = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      })) as Todo[];
      callback(todos);
    });
};

export const deleteTodo = async (id: string) => {
  await todosRef().doc(id).delete();
};

export const toggleTodo = async (id: string, completed: boolean) => {
  await todosRef().doc(id).update({ completed });
};
