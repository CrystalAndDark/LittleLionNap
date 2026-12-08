package auth

import (
	"sync"
	"time"
)

// Limiter 是进程内的登录失败计数器，防止暴力破解。
type Limiter struct {
	mu     sync.Mutex
	items  map[string]*bucket
	window time.Duration
	max    int
}

type bucket struct {
	times []time.Time
}

// NewLimiter 创建一个窗口期内允许 max 次失败的限制器。
func NewLimiter(window time.Duration, max int) *Limiter {
	return &Limiter{items: make(map[string]*bucket), window: window, max: max}
}

// Allow 返回该 key 当前是否仍可尝试登录。
func (l *Limiter) Allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	b, ok := l.items[key]
	if !ok {
		return true
	}
	cutoff := time.Now().Add(-l.window)
	kept := b.times[:0]
	for _, t := range b.times {
		if t.After(cutoff) {
			kept = append(kept, t)
		}
	}
	b.times = kept
	return len(b.times) < l.max
}

// Fail 记录一次失败。
func (l *Limiter) Fail(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()

	b, ok := l.items[key]
	if !ok {
		b = &bucket{}
		l.items[key] = b
	}
	b.times = append(b.times, time.Now())
}

// Reset 在登录成功后清空该 key 的失败记录。
func (l *Limiter) Reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.items, key)
}
