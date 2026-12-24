// espera: W-division-entera-formula
#include <stdio.h>
float Celsius(float F) {
    return 5 / 9 * (F - 32);
}
int main() {
    printf("%.2f", Celsius(50));
}
