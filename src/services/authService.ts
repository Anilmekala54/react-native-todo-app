// src/services/authService.ts
import auth from '@react-native-firebase/auth';

/**
 * Register a new user with email and password
 * (Auth only – NO Firestore)
 */
export const registerUser = async (email: string, password: string) => {
  try {
    const userCredential =
      await auth().createUserWithEmailAndPassword(email, password);

    console.log(
      'User registered successfully:',
      userCredential.user.uid
    );

    return userCredential.user;
  } catch (error: any) {
    console.error('Registration error:', error);
    throw handleAuthError(error);
  }
};

/**
 * Login user
 */
export const loginUser = async (email: string, password: string) => {
  try {
    const userCredential =
      await auth().signInWithEmailAndPassword(email, password);

    console.log(
      'User logged in successfully:',
      userCredential.user.uid
    );

    return userCredential.user;
  } catch (error: any) {
    console.error('Login error:', error);
    throw handleAuthError(error);
  }
};

/**
 * Logout user
 */
export const logoutUser = async () => {
  await auth().signOut();
};

/**
 * Get current user
 */
export const getCurrentUser = () => {
  return auth().currentUser;
};

/**
 * Friendly error handler
 */
const handleAuthError = (error: any): Error => {
  let message = 'Something went wrong. Please try again.';

  switch (error.code) {
    case 'auth/email-already-in-use':
      message = 'Email already registered. Please login.';
      break;
    case 'auth/invalid-email':
      message = 'Invalid email address.';
      break;
    case 'auth/weak-password':
      message = 'Password must be at least 6 characters.';
      break;
    case 'auth/user-not-found':
      message = 'User not found.';
      break;
    case 'auth/wrong-password':
      message = 'Incorrect password.';
      break;
  }

  return new Error(message);
};
