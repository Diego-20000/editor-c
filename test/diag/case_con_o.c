// espera: W-switch
#include <stdio.h>
int main() {
    int A = 2, B = 3, S = 0, I;
    switch (A) {
        case 1 || 2:
            S = 1;
            break;
    }
    printf("%d%d%d", A, B, S);
}
