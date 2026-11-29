import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

/** Show the exact new value immediately; animate its presentation, not the amount. */
export function AnimatedValue({ value, children }: {
    value: string | number;
    children?: ReactNode;
}) {
    const reduced = useReducedMotion();
    return <motion.span
        key={value}
        className="animated-value"
        initial={reduced ? false : { opacity: 0.65, y: 5, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reduced ? 0 : 0.24, ease: 'easeOut' }}
    >
        {children ?? value}
    </motion.span>;
}
