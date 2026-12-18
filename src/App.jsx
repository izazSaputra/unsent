import Hero from "./Components/Hero/Hero";
import Dock from "./Components/Dock/Dock";

const App = () => {
  return (
    <>
      <main>
        <Hero />
        <section id="author" />
        <section id="samira-travel" />
        <section id="smilework" />
        <section id="akar" />
        <section id="epilogue" />
      </main>
      <Dock />
    </>
  );
};

export default App;
