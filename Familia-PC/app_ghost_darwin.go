//go:build darwin

package main

/*
#cgo CFLAGS: -x objective-c
#cgo LDFLAGS: -framework Cocoa
#import <Cocoa/Cocoa.h>

static void setMacWindowClickThrough(int enable) {
    dispatch_async(dispatch_get_main_queue(), ^{
        NSArray *windows = [[NSApplication sharedApplication] windows];
        for (NSWindow *win in windows) {
            if ([[win title] isEqualToString:@"Familia"]) {
                [win setIgnoresMouseEvents:(enable != 0)];
            }
        }
    });
}
*/
import "C"

import (
	"golang.design/x/hotkey"
)

type platformState struct{}

func (w *WindowService) initPlatformWindow() {}

func (w *WindowService) applyPlatformClickThrough(passThrough bool) {
	if passThrough {
		C.setMacWindowClickThrough(1)
	} else {
		C.setMacWindowClickThrough(0)
	}
}

func (w *WindowService) getCursorRelativeNormalized() (float64, float64, int32, int32, bool) {
	return 0, 0, 0, 0, false
}

func getGhostHotkeyModifiers() []hotkey.Modifier {
	return []hotkey.Modifier{hotkey.ModOption, hotkey.ModCmd}
}
