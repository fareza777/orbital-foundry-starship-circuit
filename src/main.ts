import './ui/styles.css';
import { OrbitalFoundryApp } from './ui/appUI';

const root = document.getElementById('app');
if (root) {
  const app = new OrbitalFoundryApp(root);
  void app.boot();
}
