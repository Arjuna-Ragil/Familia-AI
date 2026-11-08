import { useState, useEffect } from 'react';

export function useTypewriter({ isLoading = false } = {}) {
  const [fullText, setFullText] = useState("");
  const [displayedText, setDisplayedText] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    if (isTyping && displayedText.length < fullText.length) {
      const timeoutId = setTimeout(() => {
        setDisplayedText(fullText.slice(0, displayedText.length + 1));
      }, 35);
      return () => clearTimeout(timeoutId);
    } else if (isTyping && displayedText.length === fullText.length) {
      setIsTyping(false);
    }
  }, [displayedText, isTyping, fullText]);

  useEffect(() => {
    if (!isTyping && displayedText && !isLoading) {
      const clearTimer = setTimeout(() => {
        setDisplayedText("");
      }, 60000);
      return () => clearTimeout(clearTimer);
    }
  }, [isTyping, displayedText, isLoading]);

  const startTyping = (text) => {
    setFullText(text || "");
    setDisplayedText("");
    setIsTyping(true);
  };

  const clearText = () => {
    setFullText("");
    setDisplayedText("");
    setIsTyping(false);
  };

  return {
    fullText,
    setFullText,
    displayedText,
    setDisplayedText,
    isTyping,
    setIsTyping,
    startTyping,
    clearText
  };
}

