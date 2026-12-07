/**
 * A 3×3 unlock pattern, drawn with React Native's PanResponder and plain
 * Views — no native module. Dots are numbered 0–8, row by row.
 *
 * Touches are read with locationX/Y, which are relative to the view under the
 * finger; every child has pointerEvents="none" so that view is always the
 * grid itself.
 */
import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';

export const MIN_DOTS = 4;

interface Point {
  x: number;
  y: number;
}

interface Props {
  onComplete: (dots: number[]) => void;
  disabled?: boolean;
  /** A new drawing has begun — the parent should clear any error. */
  onStart?: () => void;
  /** Paints the grid red. */
  error?: boolean;
}

export function PatternPad({ onComplete, onStart, disabled = false, error = false }: Props) {
  const [size, setSize] = useState(0);
  const [dots, setDots] = useState<number[]>([]);
  const [finger, setFinger] = useState<Point | null>(null);

  // PanResponder is created once; these refs give its handlers fresh values.
  const sizeRef = useRef(0);
  const dotsRef = useRef<number[]>([]);
  const disabledRef = useRef(disabled);
  const onCompleteRef = useRef(onComplete);
  const onStartRef = useRef(onStart);
  disabledRef.current = disabled;
  onCompleteRef.current = onComplete;
  onStartRef.current = onStart;

  const centre = (i: number, s: number): Point => ({
    x: ((i % 3) + 0.5) * (s / 3),
    y: (Math.floor(i / 3) + 0.5) * (s / 3),
  });

  const track = (x: number, y: number) => {
    const s = sizeRef.current;
    setFinger({ x, y });
    for (let i = 0; i < 9; i++) {
      const c = centre(i, s);
      if (Math.hypot(c.x - x, c.y - y) < s / 9 && !dotsRef.current.includes(i)) {
        dotsRef.current = [...dotsRef.current, i];
        setDots(dotsRef.current);
      }
    }
  };

  const finish = () => {
    const drawn = dotsRef.current;
    dotsRef.current = [];
    setDots([]);
    setFinger(null);
    if (drawn.length > 0) onCompleteRef.current(drawn);
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !disabledRef.current,
        onMoveShouldSetPanResponder: () => !disabledRef.current,
        onPanResponderGrant: (e) => {
          onStartRef.current?.();
          track(e.nativeEvent.locationX, e.nativeEvent.locationY);
        },
        onPanResponderMove: (e) => track(e.nativeEvent.locationX, e.nativeEvent.locationY),
        onPanResponderRelease: finish,
        onPanResponderTerminate: finish,
      }),
    [],
  );

  const tint = error ? '#C62828' : '#5E35B1';
  const points = dots.map((i) => centre(i, size));
  const segments: [Point, Point][] = points.slice(1).map((p, k) => [points[k], p]);
  if (finger && points.length > 0) segments.push([points[points.length - 1], finger]);

  return (
    <View
      style={[styles.grid, disabled && styles.disabled]}
      onLayout={(e) => {
        sizeRef.current = e.nativeEvent.layout.width;
        setSize(e.nativeEvent.layout.width);
      }}
      {...responder.panHandlers}
      accessibilityLabel="Pattern grid"
      testID="pattern-grid"
    >
      {size > 0 && segments.map(([a, b], k) => <Line key={k} from={a} to={b} color={tint} />)}
      {size > 0 &&
        Array.from({ length: 9 }, (_, i) => {
          const c = centre(i, size);
          const on = dots.includes(i);
          return (
            <View
              key={i}
              pointerEvents="none"
              testID={`pattern-dot-${i}`}
              style={[
                styles.dot,
                { left: c.x - DOT / 2, top: c.y - DOT / 2 },
                on && { backgroundColor: tint, transform: [{ scale: 1.4 }] },
              ]}
            />
          );
        })}
    </View>
  );
}

function Line({ from, to, color }: { from: Point; to: Point; color: string }) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (from.x + to.x) / 2 - length / 2,
        top: (from.y + to.y) / 2 - 2,
        width: length,
        height: 4,
        borderRadius: 2,
        backgroundColor: color,
        opacity: 0.6,
        transform: [{ rotate: `${angle}rad` }],
      }}
    />
  );
}

const DOT = 18;

const styles = StyleSheet.create({
  grid: { width: '80%', maxWidth: 320, aspectRatio: 1, alignSelf: 'center' },
  disabled: { opacity: 0.35 },
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: '#B0A8C0',
  },
});
