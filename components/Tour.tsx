import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';

export interface TourStep {
  elementId: string;
  title: string;
  content: string;
  position?: 'top' | 'bottom' | 'left' | 'right';
}

interface TourProps {
  isOpen: boolean;
  onClose: () => void;
  steps: TourStep[];
}

export const Tour = ({ isOpen, onClose, steps }: TourProps) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (isOpen && steps[currentStep]) {
      const element = document.getElementById(steps[currentStep].elementId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        
        const updateRect = () => {
          const rect = element.getBoundingClientRect();
          setTargetRect(rect);
        };
        
        // Update rect after a short delay to allow for scrolling
        const timeoutId = setTimeout(updateRect, 300);

        window.addEventListener('resize', updateRect);
        
        return () => {
          clearTimeout(timeoutId);
          window.removeEventListener('resize', updateRect);
        };

      } else {
        // If element not found, skip to next or close
        handleNext();
      }
    }
  }, [isOpen, currentStep, steps]);

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };
  
  const handleClose = () => {
      setCurrentStep(0);
      onClose();
  }

  if (!isOpen || !targetRect) {
    return null;
  }

  const step = steps[currentStep];
  const tooltipStyle: React.CSSProperties = {};
  const position = step.position || 'bottom';

  // Basic positioning logic
  switch (position) {
    case 'top':
      tooltipStyle.top = `${targetRect.top - 10}px`;
      tooltipStyle.left = `${targetRect.left + targetRect.width / 2}px`;
      tooltipStyle.transform = 'translate(-50%, -100%)';
      break;
    case 'bottom':
      tooltipStyle.top = `${targetRect.bottom + 10}px`;
      tooltipStyle.left = `${targetRect.left + targetRect.width / 2}px`;
      tooltipStyle.transform = 'translateX(-50%)';
      break;
    case 'left':
      tooltipStyle.top = `${targetRect.top + targetRect.height / 2}px`;
      tooltipStyle.left = `${targetRect.left - 10}px`;
      tooltipStyle.transform = 'translate(-100%, -50%)';
      break;
    case 'right':
      tooltipStyle.top = `${targetRect.top + targetRect.height / 2}px`;
      tooltipStyle.left = `${targetRect.right + 10}px`;
      tooltipStyle.transform = 'translateY(-50%)';
      break;
  }
  
  // Adjust if off-screen (simple version)
  if (tooltipRef.current) {
      const tooltipRect = tooltipRef.current.getBoundingClientRect();
      if (tooltipRect.right > window.innerWidth - 16) {
          tooltipStyle.left = `${window.innerWidth - tooltipRect.width - 16}px`;
      }
      if (tooltipRect.left < 16) {
          tooltipStyle.left = '16px';
      }
  }


  return (
    <div className="fixed inset-0 z-[100]">
      {/* Overlay */}
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={handleClose}></div>
      
      {/* Highlight Box */}
      <div 
        className="fixed border-2 border-cyan-400 rounded-lg shadow-2xl transition-all duration-300 pointer-events-none"
        style={{
          top: targetRect.top - 5,
          left: targetRect.left - 5,
          width: targetRect.width + 10,
          height: targetRect.height + 10,
        }}
      ></div>

      {/* Tooltip */}
      <div
        ref={tooltipRef}
        className="fixed bg-slate-800 rounded-lg shadow-xl p-4 w-80 border border-slate-700 transition-all duration-300"
        style={tooltipStyle}
      >
        <h3 className="text-lg font-bold text-cyan-400 mb-2">{step.title}</h3>
        <p className="text-sm text-slate-300 mb-4">{step.content}</p>

        <div className="flex justify-between items-center">
          <span className="text-xs text-slate-500">{currentStep + 1} / {steps.length}</span>
          <div className="flex gap-2">
            <button onClick={handleClose} className="text-sm text-slate-400 hover:text-white transition-colors">Pular</button>
            {currentStep > 0 && <button onClick={handlePrev} className="text-sm bg-slate-600 hover:bg-slate-500 text-white font-semibold py-1 px-3 rounded-md transition-colors">Anterior</button>}
            <button onClick={handleNext} className="text-sm bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-1 px-3 rounded-md transition-colors">
              {currentStep === steps.length - 1 ? 'Concluir' : 'Próximo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
